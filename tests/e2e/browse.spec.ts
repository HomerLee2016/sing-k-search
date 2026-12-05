import { expect, test } from '@playwright/test';
import { press, row, search, songSheet, typeSearch } from './helpers';

test('Artists groups songs by artist, and a tap opens that artist\'s songs in a modal', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('link', { name: 'Artists' }));
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(page.getByRole('link', { name: 'Artists' })).toHaveAttribute('aria-current', 'page');
  await expect(search(page)).toBeHidden();
  const iu = page.getByRole('button', { name: /^아이유 \(IU\), \d+ songs$/ });
  await expect(iu).toBeVisible();
  await press(iu);
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(page.getByRole('dialog').locator('h2')).toHaveText('아이유 (IU)');
  expect(await page.getByRole('dialog').locator('[data-sheet-results] .row').count()).toBeGreaterThan(2);
});

test('Recent lists the songs opened on this phone, last opened first', async ({ page }) => {
  await page.goto('./#/top');
  await expect(page.locator('[data-top-empty]')).toContainText('No recent songs yet');

  await press(page.getByRole('link', { name: 'Search' }));
  for (const title of ['Flower', 'Rapids', 'Rapids']) {
    await typeSearch(page, title);
    await press(row(page, title).locator('[data-open]'));
    await expect(songSheet(page)).toBeVisible();
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }

  await press(page.getByRole('link', { name: 'Recent' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids', 'Flower']); // Rapids was opened last
  await expect(page.locator('[data-results] .rank')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids', 'Flower']);

  // Opening from Recent counts too (the song moves to the top), and the star works here like everywhere else.
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await press(page.getByRole('link', { name: 'Artists' }));
  await press(page.getByRole('link', { name: 'Recent' }));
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

test('an artist opens a modal with only their songs; several can be saved before closing', async ({ page }) => {
  await page.goto('./#/artists');
  await page.getByRole('searchbox', { name: 'Search artists' }).fill('ㅇㅇㅇ');
  await page.locator('[data-artist]').first().click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/#\/artists$/);
  const artist = await sheet.locator('h2').textContent();
  const subs = await sheet.locator('[data-sheet-results] .row-sub').allTextContents();
  expect(subs.length).toBeGreaterThan(0);
  for (const sub of subs) expect(sub).toBe(artist);
  // the modal has its own filter box and sort
  await expect(sheet.getByRole('searchbox')).toBeVisible();
  await expect(sheet.locator('[data-sorts]')).toBeVisible();
  // pick two songs, the modal stays open
  const stars = sheet.locator('[data-star]');
  await press(stars.nth(0));
  await expect(stars.nth(0)).toHaveAttribute('aria-pressed', 'true');
  if ((await stars.count()) > 1) {
    await press(stars.nth(1));
    await expect(stars.nth(1)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/artists$/);
});

test('the artist modal filters its songs and sorts them', async ({ page }) => {
  await page.goto('./#/artists');
  await page.locator('[data-artist]').first().click();
  const sheet = page.getByRole('dialog');
  const box = sheet.getByRole('searchbox');
  await box.fill('zzzzqqq');
  await expect(sheet.getByText('No song')).toBeVisible();
  await box.fill('');
  await expect(sheet.locator('[data-sheet-results] .row').first()).toBeVisible();
  await sheet.locator('[data-sort-id="title"]').click();
  await expect(sheet.locator('[data-sort-id="title"]')).toHaveAttribute('aria-pressed', 'true');
});

test('Artists finds an artist by another of its names', async ({ page }) => {
  await page.goto('./#/artists');
  const box = page.getByRole('searchbox', { name: 'Search artists' });
  await box.fill('방탄소년단');
  await expect(page.locator('[data-artist]')).toHaveCount(1);
  await expect(page.locator('[data-artist]')).toContainText('BTS');
  await box.fill('Unknown Band');
  await expect(page.locator('[data-artist]')).toHaveCount(2); // the band, and its related artist 아이유 (IU)
  await box.fill('bangtan boys');
  await expect(page.getByRole('button', { name: /^BTS, \d+ songs$/ })).toBeVisible();
});

test('Artists search is the same smart search as songs: initials, sound-alike spellings, a typo', async ({ page }) => {
  await page.goto('./#/artists');
  const box = page.getByRole('searchbox', { name: 'Search artists' });
  await box.fill('ㅇㅇㅇ'); // 초성, as in Search
  await expect(page.locator('[data-artist]')).toHaveCount(1); // the answer has arrived
  await expect(page.locator('[data-artist]')).toHaveText(/아이유/);
  await box.fill('aiyu'); // a sound-alike spelling
  await expect(page.getByRole('button', { name: /^아이유 \(IU\), \d+ songs$/ })).toBeVisible();
  await box.fill('아이우'); // one letter off
  await expect(page.getByRole('button', { name: /^아이유 \(IU\), \d+ songs$/ })).toBeVisible();
});

test('the artist modal slides down when closed and is only removed once the slide has finished', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./#/artists');
  await press(page.locator('[data-artist]').first());
  const sheet = page.locator('#artist-sheet');
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate((el) => el.getAnimations().length)).toBe(0); // opening slide done
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toHaveClass(/closing/); // still on screen, sliding
  await expect(sheet).toHaveJSProperty('open', true);
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await press(page.locator('[data-artist]').first()); // taps work again right after
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('with reduced motion the artist modal opens and closes without a slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/artists');
  await press(page.locator('[data-artist]').first());
  const sheet = page.locator('#artist-sheet');
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.getAnimations().length)).toBe(0);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
});

test('a message after saving inside the artist modal shows above the modal, not behind it until it closes', async ({ page }) => {
  await page.goto('./#/artists');
  await press(page.locator('[data-artist]').first());
  const sheet = page.locator('#artist-sheet');
  await expect(sheet).toBeVisible();
  await press(sheet.locator('[data-star]').first());
  const toast = page.locator('.toast');
  await expect(toast).toHaveText('Saved');
  // In the top layer, so the open modal does not cover it (it cannot be tapped: the modal makes the rest of the page inert).
  expect(await toast.evaluate((el) => el.matches(':popover-open'))).toBe(true);
  await expect(toast).toBeHidden(); // and it goes away on its own
});

test('"Same artist" from Recent opens the artist modal on the Artists tab', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'Flower');
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await press(page.getByRole('link', { name: 'Recent' }));
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(page.getByRole('dialog').locator('h2')).toHaveText('아이유 (IU)');
});
