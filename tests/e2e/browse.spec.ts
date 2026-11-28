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
