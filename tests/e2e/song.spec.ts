import { expect, test, type Page } from '@playwright/test';
import { press, row, search, songSheet, titles, typeSearch } from './helpers';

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

test('"Same artist" searches that artist', async ({ page }) => {
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(songSheet(page)).toBeHidden();
  await expect(search(page)).toHaveValue('아이유 (IU)');
  expect((await titles(page)).length).toBeGreaterThan(5);
});

test('a song with no number on the chosen machine says so', async ({ page }) => {
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await typeSearch(page, 'stray');
  await expect(row(page, 'Stray puppy').locator('.code')).toHaveText('—');
  await press(row(page, 'Stray puppy').locator('[data-open]'));
  await expect(songSheet(page).locator('.big-code')).toContainText('No KY number');
  await expect(songSheet(page).locator('.other-code')).toContainText('35068');
});
