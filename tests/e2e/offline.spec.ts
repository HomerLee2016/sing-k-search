import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'allow' });

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'service worker check runs on Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Load once more under the service worker so the built files are cached.
  await page.reload();
  await expect(page.locator('[data-results] .row').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-results] .row').first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search songs' }).fill('flower');
  await expect(page.locator('[data-results] .row')).toHaveCount(1);
  await context.setOffline(false);
});
