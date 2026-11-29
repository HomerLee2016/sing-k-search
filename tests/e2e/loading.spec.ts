import { expect, test } from '@playwright/test';
import { press, rows, typeSearch } from './helpers';

const SONG_FILE = '**/assets/songs-*.csv';

test('the song list is its own file, not part of the app code', async ({ page }) => {
  const files: { url: string; body: string }[] = [];
  page.on('response', async (response) => {
    if (/\/assets\//.test(response.url())) files.push({ url: response.url(), body: await response.text() });
  });
  await page.goto('./');
  await expect(rows(page).first()).toBeVisible();
  const songs = files.find((file) => file.url.endsWith('.csv'));
  const code = files.find((file) => file.url.endsWith('.js'));
  expect(songs?.body).toContain('Take the train');
  expect(code?.body).not.toContain('Take the train');
});

test('shows a spinner first, and search keeps working after it', async ({ page }) => {
  await page.route(SONG_FILE, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.goto('./');
  await expect(page.locator('[data-loading]')).toBeVisible();
  await expect(rows(page).first()).toBeVisible();
  await expect(page.locator('[data-loading]')).toHaveCount(0);
  await typeSearch(page, 'train');
  await expect(rows(page)).toHaveCount(1);
});

test('says so when the song list cannot load, and Try again recovers', async ({ page }) => {
  await page.route(SONG_FILE, (route) => route.abort());
  await page.goto('./');
  await expect(page.locator('[data-load-error]')).toContainText("Can't load songs");
  await page.unroute(SONG_FILE);
  await press(page.getByRole('button', { name: 'Try again' }));
  await expect(rows(page).first()).toBeVisible();
});

test('quick typing searches once, for the last text', async ({ page }) => {
  await page.goto('./');
  const box = page.getByRole('searchbox', { name: 'Search songs' });
  await box.pressSequentially('flower', { delay: 10 });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Flower');
});
