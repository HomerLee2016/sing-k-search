import { expect, test } from '@playwright/test';
import { press, rows, search, typeSearch } from './helpers';

const SONG_FILE = '**/assets/songs-*.csv';

test('the song list is its own file, not part of the app code', async ({ page }) => {
  // Bodies are read as they arrive and all awaited before checking, so a slow body is never missed.
  const reads: Promise<{ url: string; body: string }>[] = [];
  page.on('response', (response) => {
    if (/\/assets\//.test(response.url())) reads.push(response.text().then((body) => ({ url: response.url(), body }), () => ({ url: response.url(), body: '' })));
  });
  await page.goto('./');
  await expect(rows(page).first()).toBeVisible();
  const files = await Promise.all(reads);
  const songs = files.find((file) => file.url.endsWith('.csv') && file.body.includes('Take the train'));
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

test('searches in a worker, not on the page', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'worker list check runs on Chromium');
  await page.goto('./');
  await expect(rows(page).first()).toBeVisible();
  await expect.poll(() => page.workers().length).toBe(1);
  await typeSearch(page, 'train');
  await expect(rows(page)).toHaveCount(1);
});

test('a slow search shows a spinner in the search box and keeps the old list', async ({ page }) => {
  // Make the worker answer 900 ms late.
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, message: { type?: string }, ...rest: unknown[]) {
      if (message?.type === 'search') setTimeout(() => (post as (...args: unknown[]) => void).call(this, message, ...rest), 900);
      else (post as (...args: unknown[]) => void).call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  });
  await page.goto('./');
  await expect(rows(page).first()).toBeVisible();
  const before = await rows(page).count();
  await search(page).fill('train');
  await expect(page.locator('[data-busy]')).toBeVisible();
  await expect(rows(page)).toHaveCount(before);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('[data-busy]')).toBeHidden();
});

test('searches on the page when workers are not available', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { Worker?: unknown }).Worker = undefined;
  });
  await page.goto('./');
  await typeSearch(page, 'train');
  await expect(rows(page)).toHaveCount(1);
  await expect(page.locator('[data-busy]')).toBeHidden();
});
