import { expect, test } from '@playwright/test';
import { press, row, rows, songSheet, titles } from './helpers';

test('saving songs from a row and from the sheet; the Saved tab lists them', async ({ page }) => {
  await page.goto('./#/saved');
  await expect(page.locator('[data-saved-empty]')).toContainText('Nothing saved');
  await press(page.getByRole('link', { name: 'Search' }));

  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await expect(page.locator('.toast')).toHaveText('Saved');
  await expect(row(page, 'Flower').locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');

  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Save' }));
  await expect(songSheet(page).locator('[data-sheet-star]')).toHaveAttribute('aria-pressed', 'true');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));

  await expect(page.locator('[data-saved-count]')).toHaveText('2');
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page).toHaveURL(/#\/saved$/);
  await expect(page.getByRole('searchbox')).toBeHidden();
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
