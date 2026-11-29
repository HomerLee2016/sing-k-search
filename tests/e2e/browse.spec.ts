import { expect, test } from '@playwright/test';
import { press, row, search, songSheet, titles, typeSearch } from './helpers';

test('Artists groups songs by artist, and a tap searches that artist', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('link', { name: 'Artists' }));
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(page.getByRole('link', { name: 'Artists' })).toHaveAttribute('aria-current', 'page');
  await expect(search(page)).toBeHidden();
  const iu = page.getByRole('button', { name: /^아이유 \(IU\), \d+ songs$/ });
  await expect(iu).toBeVisible();
  await press(iu);
  await expect(page).not.toHaveURL(/artists/);
  await expect(search(page)).toHaveValue('아이유 (IU)');
  expect((await titles(page)).length).toBeGreaterThan(5);
});

test('Top ranks the songs opened most on this phone', async ({ page }) => {
  await page.goto('./#/top');
  await expect(page.locator('[data-top-empty]')).toContainText('No top songs yet');

  await press(page.getByRole('link', { name: 'Search' }));
  for (const title of ['Flower', 'Rapids', 'Rapids']) {
    await typeSearch(page, title);
    await press(row(page, title).locator('[data-open]'));
    await expect(songSheet(page)).toBeVisible();
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }

  await press(page.getByRole('link', { name: 'Top' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids', 'Flower']);
  await expect(page.locator('[data-results] .rank')).toHaveText(['1', '2']);

  await page.reload();
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids', 'Flower']);

  // Opening from Top counts too, and the star works here like everywhere else.
  for (let i = 0; i < 2; i += 1) {
    await press(row(page, 'Flower').locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  await press(page.getByRole('link', { name: 'Artists' }));
  await press(page.getByRole('link', { name: 'Top' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Flower', 'Rapids']);
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await expect(page.locator('[data-saved-count]')).toHaveText('1');
});

test('Artists can be searched and sorted by name or song count', async ({ page }) => {
  await page.goto('./#/artists');
  const names = () => page.locator('[data-artists] .row-title').allTextContents();
  const box = page.getByRole('searchbox', { name: 'Search artists' });
  const all = await names();
  expect(all.length).toBeGreaterThan(1);

  await box.fill('ㅇㅇㅇ');
  await expect(box).toBeFocused();
  await expect.poll(names).toEqual(['아이유 (IU)']);
  await box.fill('zzzqq');
  await expect(page.locator('[data-no-artists]')).toBeVisible();
  await box.fill('');
  await expect.poll(names).toEqual(all);

  const sort = page.getByRole('group', { name: 'Sort by' });
  await press(sort.getByRole('button', { name: 'Songs' }));
  await expect(sort.getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-pressed', 'true');
  const counts = (await page.locator('[data-artists] .count').allTextContents()).map(Number);
  expect(counts).toEqual([...counts].sort((a, b) => b - a));
  await press(sort.getByRole('button', { name: 'A–Z' }));
  expect(await names()).toEqual(all);
});

test('tapping an artist slides Search back in from the left, and taps still work', async ({ page }) => {
  await page.goto('./#/artists');
  await page.locator('[data-artist]').first().click();
  await expect(page).not.toHaveURL(/artists/);
  await expect(page.locator('#content')).toHaveClass(/slide-back/);
  await expect(page.locator('#content')).not.toHaveClass(/slide-back/); // the class is removed when the animation ends
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});

test('with reduced motion there is no slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/artists');
  await page.locator('[data-artist]').first().click();
  const name = await page.locator('#content').evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe('none');
});
