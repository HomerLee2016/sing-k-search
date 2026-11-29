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
  await expect(about).toContainText('github.com/HomerLee2016/sing-k-search/issues');
  await expect(settingsSheet(page).locator('a')).toHaveCount(0);
});
