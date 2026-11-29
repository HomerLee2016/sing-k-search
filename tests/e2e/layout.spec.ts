import { expect, test, type Page } from '@playwright/test';
import { press, row, settingsSheet, songSheet } from './helpers';

// "No dead ends": a home-screen app has no browser back button, so every screen
// and sheet must offer an in-app way back. Also: nothing scrolls sideways.

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function navVisible(page: Page) {
  await expect(page.getByRole('link', { name: 'Search' })).toBeInViewport();
  for (const tab of ['Artists', 'Recent', /Saved/]) await expect(page.getByRole('link', { name: tab })).toBeInViewport();
}

for (const scheme of ['light', 'dark'] as const) {
  test(`every screen keeps the nav, has a close on each sheet, and fits the width (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    await navVisible(page);
    await noSideScroll(page);

    await press(row(page, 'I\'ll be the audience').locator('[data-open]'));
    await expect(songSheet(page).getByRole('button', { name: 'Close' })).toBeInViewport();
    await noSideScroll(page);
    await press(songSheet(page).getByRole('button', { name: 'Close' }));

    await press(page.getByRole('button', { name: 'Settings' }));
    await expect(settingsSheet(page).getByRole('button', { name: 'Close' })).toBeInViewport();
    await press(settingsSheet(page).getByRole('button', { name: 'Close' }));

    for (const tab of ['Artists', 'Recent', /Saved/] as const) {
      await press(page.getByRole('link', { name: tab }));
      await navVisible(page);
      await noSideScroll(page);
    }
    await press(page.getByRole('link', { name: 'Search' }));
    await expect(page.getByRole('searchbox')).toBeVisible();

    // The brand also leads home.
    await page.goto('./#/saved');
    await press(page.getByRole('link', { name: 'Sing-K home' }));
    await expect(page.getByRole('searchbox')).toBeVisible();
  });
}

test('a very long title stays on screen', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const title = document.querySelector('.row-title');
    if (title) title.textContent = 'A very long song title that goes on and on and on and on and on';
  });
  await noSideScroll(page);
});

test('touch targets are at least 40px on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./');
  const targets = page.locator('.segments button, [data-open-settings], [data-star], [data-open], .nav a');
  for (const box of await targets.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ w: r.width, h: r.height })))) {
    expect(box.w).toBeGreaterThanOrEqual(40);
    expect(box.h).toBeGreaterThanOrEqual(40);
  }
});

test('text keeps 4.5:1 contrast in both themes', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('./');
    const worst = await page.evaluate(() => {
      const lum = (rgb: string) => {
        const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((v) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const bgOf = (el: Element | null): string => {
        while (el) {
          const bg = getComputedStyle(el).backgroundColor;
          if (bg && !bg.endsWith(', 0)') && bg !== 'transparent') return bg;
          el = el.parentElement;
        }
        return getComputedStyle(document.body).backgroundColor;
      };
      let min = 21;
      for (const el of document.querySelectorAll('.row-title, .row-sub, .code, .chip, .nav a, .segments button, .brand')) {
        const a = lum(getComputedStyle(el).color);
        const b = lum(bgOf(el));
        min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
      return min;
    });
    expect(worst, `${scheme} theme`).toBeGreaterThanOrEqual(4.5);
  }
});
