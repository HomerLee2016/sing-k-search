import { expect, test } from '@playwright/test';
import { press, row, rows, search, songSheet, titles, typeSearch } from './helpers';

test('saving songs from a row and from the sheet; the Saved tab lists them', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page.locator('[data-saved-empty]')).toContainText('Nothing saved');
  await press(page.getByRole('link', { name: 'Search' }));

  await typeSearch(page, 'Flower');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await expect(page.locator('.toast')).toHaveText('Saved');
  await expect(row(page, 'Flower').locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');

  await typeSearch(page, 'Rapids');
  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Save' }));
  await expect(songSheet(page).locator('[data-sheet-star]')).toHaveAttribute('aria-pressed', 'true');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));

  await expect(page.locator('[data-saved-count]')).toHaveText('2');
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page).toHaveURL(/#\/saved$/);
  await expect(search(page)).toBeHidden(); // the Search tab's box is not here; Saved has its own
  await expect(page.getByRole('searchbox', { name: 'Search saved songs' })).toBeVisible();
  expect(await titles(page)).toEqual(['Rapids', 'Flower']);

  await page.reload();
  expect(await titles(page)).toEqual(['Rapids', 'Flower']);

  await press(row(page, 'Flower').getByRole('button', { name: 'Remove Flower' }));
  await expect(page.locator('.toast')).toHaveText('Removed from Saved');
  await expect(rows(page)).toHaveCount(1);

  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Saved' }));
  await expect(songSheet(page).locator('[data-sheet-star]')).toHaveAttribute('aria-pressed', 'false');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await expect(page.locator('[data-saved-empty]')).toBeVisible();
  await expect(page.locator('[data-saved-count]')).toBeHidden();
});

test('"Same artist" from the Saved tab goes back to Search', async ({ page }) => {
  await page.goto('./');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await press(page.getByRole('link', { name: /Saved/ }));
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(page).not.toHaveURL(/saved/);
  await expect(page.getByRole('searchbox')).toHaveValue('아이유 (IU)');
});

test('Saved can be searched, so a song is easy to find and remove', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Flower', 'Rapids']) {
    await typeSearch(page, title);
    await press(row(page, title).getByRole('button', { name: `Save ${title}` }));
  }
  await press(page.getByRole('link', { name: /Saved/ }));
  const box = page.getByRole('searchbox', { name: 'Search saved songs' });
  await box.fill('flow');
  await expect(box).toHaveValue('flow');
  await expect.poll(() => titles(page)).toEqual(['Flower']);
  await press(row(page, 'Flower').getByRole('button', { name: 'Remove Flower' }));
  await expect(page.locator('[data-saved-no-match]')).toContainText('No match');
  await box.fill('');
  await expect.poll(() => titles(page)).toEqual(['Rapids']);
});
