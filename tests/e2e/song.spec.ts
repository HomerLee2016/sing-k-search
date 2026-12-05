import { expect, test, type Page } from '@playwright/test';
import { artistSheet, press, row, search, songSheet, typeSearch } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('the song sheet shows the number as big keys plus the other machine', async ({ page }) => {
  await typeSearch(page, 'Take the train');
  await press(row(page, 'Take the train').locator('[data-open]'));
  const sheet = songSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.song-title')).toHaveText('Take the train');
  await expect(sheet.locator('.key')).toHaveText(['3', '1', '8', '7', '4']);
  await expect(sheet.locator('.big-code-label')).toHaveText('TJ');
  await expect(sheet.locator('.other-code')).toContainText('86349');
  await expect(sheet.locator('.song-aliases')).toHaveText('기차를 타고');
});

for (const [how, close] of [
  ['the X button', async (page: Page) => press(songSheet(page).getByRole('button', { name: 'Close' }))],
  ['Escape', async (page: Page) => page.keyboard.press('Escape')],
  ['a tap outside', async (page: Page) => page.mouse.click(5, 5)],
] as const) {
  test(`the song sheet closes with ${how} and keeps the search`, async ({ page }) => {
    await typeSearch(page, 'flower');
    await press(row(page, 'Flower').locator('[data-open]'));
    await expect(songSheet(page)).toBeVisible();
    await close(page);
    await expect(songSheet(page)).toBeHidden();
    await expect(search(page)).toHaveValue('flower');
  });
}

test('a song with two artists shows both names and has one button per artist', async ({ page }) => {
  await typeSearch(page, 'Z Duet');
  await expect(row(page, 'Z Duet').locator('.row-sub')).toContainText('BTS, Duo Star');
  await press(row(page, 'Z Duet').locator('[data-open]'));
  await expect(songSheet(page).locator('.song-artist')).toHaveText('BTS, Duo Star');
  await expect(songSheet(page).getByRole('button', { name: 'Same artist' })).toHaveCount(0);
  await press(songSheet(page).getByRole('button', { name: 'Duo Star' }));
  await expect(artistSheet(page).locator('#artist-sheet-title')).toHaveText('Duo Star');
  await expect(artistSheet(page).locator('[data-sheet-results] .row-title')).toHaveText(['Z Duet']);
});

test('"Same artist" opens that artist\'s modal on the Artists tab', async ({ page }) => {
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(songSheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(page.getByRole('link', { name: 'Artists' })).toHaveAttribute('aria-current', 'page');
  await expect(artistSheet(page)).toBeVisible();
  await expect(artistSheet(page).locator('#artist-sheet-title')).toHaveText('아이유 (IU)');
  expect(await artistSheet(page).locator('[data-sheet-results] .row').count()).toBeGreaterThan(2);
  await press(artistSheet(page).getByRole('button', { name: 'Close' }));
  await expect(artistSheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/artists$/);
});

test('a song with no number on the chosen machine says so', async ({ page }) => {
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await typeSearch(page, 'stray');
  await expect(row(page, 'Stray puppy').locator('.code')).toHaveText('—');
  await press(row(page, 'Stray puppy').locator('[data-open]'));
  await expect(songSheet(page).locator('.big-code')).toContainText('No KY number');
  await expect(songSheet(page).locator('.other-code')).toContainText('35068');
});
