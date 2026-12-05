import { expect, test } from '@playwright/test';
import { press, settingsSheet } from './helpers';

const theme = (page: import('@playwright/test').Page) => page.locator('html');

test('Device is the default and follows the phone setting live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#0d0b14');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');

  await press(page.getByRole('button', { name: 'Settings' }));
  await expect(settingsSheet(page).getByRole('radio', { name: 'Device' })).toHaveAttribute('aria-checked', 'true');
});

test('Light and Dark override the phone and are remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./');
  await press(page.getByRole('button', { name: 'Settings' }));
  const sheet = settingsSheet(page);
  await press(sheet.getByRole('radio', { name: 'Dark' }));
  await expect(sheet.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'dark' });
  await press(page.getByRole('button', { name: 'Settings' }));
  await press(settingsSheet(page).getByRole('radio', { name: 'Light' }));
  await expect(theme(page)).toHaveAttribute('data-theme', 'light');
  await press(settingsSheet(page).getByRole('button', { name: 'Close' }));
  await expect(settingsSheet(page)).toBeHidden();
});

test('Settings shows the disclaimer and the data credit', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('button', { name: 'Settings' }));
  const about = settingsSheet(page).locator('[data-about]');
  await expect(about).toContainText('Unofficial, non-commercial');
  await expect(about).toContainText('TJ Media');
  await expect(about).toContainText('Keumyoung');
  await expect(about).toContainText('Namu Wiki');
  await expect(about).toContainText('karaoke-codes by benjiminii');
  await expect(about).toContainText('do not scrape');
  await expect(about).toContainText('github.com/HomerLee2016/sing-k-search/issues');
  await expect(settingsSheet(page).locator('a')).toHaveCount(0);
});

test('Text size: Medium is the default, Small and Large rescale the text and are remembered', async ({ page }) => {
  await page.goto('./');
  const title = page.locator('.row-title').first();
  const size = async () => Number.parseFloat(await title.evaluate((el) => getComputedStyle(el).fontSize));
  await expect(page.locator('html')).toHaveAttribute('data-text', 'medium');
  const medium = await size();

  await press(page.getByRole('button', { name: 'Settings' }));
  const sheet = settingsSheet(page);
  await expect(sheet.getByRole('radio', { name: 'Medium' })).toHaveAttribute('aria-checked', 'true');
  await press(sheet.getByRole('radio', { name: 'Large' }));
  await expect(sheet.getByRole('radio', { name: 'Large' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
  expect(await size()).toBeGreaterThan(medium);

  await press(sheet.getByRole('radio', { name: 'Small' }));
  await expect(page.locator('html')).toHaveAttribute('data-text', 'small');
  expect(await size()).toBeLessThan(medium);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'small');
});

test('Large text still fits the width and keeps the nav on screen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sing-k:v1', JSON.stringify({ textSize: 'large' })));
  await page.goto('./');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole('link', { name: 'Saved' })).toBeInViewport();
});

test('Settings shows the day the song list was last updated', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('button', { name: 'Settings' }));
  await expect(settingsSheet(page).locator('[data-data-updated]')).toHaveText(/^Song list updated \d{4}-\d{2}-\d{2}$/);
});
