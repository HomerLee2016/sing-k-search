import { expect, test } from '@playwright/test';
import { artistSheet, press, rows, songSheet, titles, typeSearch } from './helpers';

// Two rows with the same title and artist but different codes (owner decision 30 Nov): both must show, and save, open and count on their own.
test('two songs with the same title and artist both show and save on their own', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'Twin Echo');
  await expect(rows(page)).toHaveCount(2);
  expect(await titles(page)).toEqual(['Twin Echo', 'Twin Echo']);
  await expect(rows(page).nth(0)).toContainText('71001');
  await expect(rows(page).nth(1)).toContainText('71002');

  await press(rows(page).nth(1).locator('[data-star]'));
  await expect(rows(page).nth(1).locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page).nth(0).locator('[data-star]')).toHaveAttribute('aria-pressed', 'false');

  await press(rows(page).nth(0).locator('[data-open]'));
  await expect(songSheet(page)).toContainText('71001');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));

  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('71002');
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('71002');

  await press(page.getByRole('link', { name: /Recent/ }));
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('71001');
});

test('the artist modal lists both twins', async ({ page }) => {
  await page.goto('./#/artists');
  await press(page.locator('[data-artist]', { hasText: 'Unknown Band' }));
  await expect(artistSheet(page).locator('.row-title', { hasText: 'Twin Echo' })).toHaveCount(2);
});
