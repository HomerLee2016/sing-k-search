import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';

/** How many songs the browser-test song list holds, read from the file, so adding a row never breaks a count. */
export const FIXTURE_SONGS = readFileSync(new URL('../fixtures/songs.csv', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line.trim() && !line.startsWith('#')).length - 1; // minus the header

export const search = (page: Page) => page.getByRole('searchbox', { name: 'Search songs' });
export const rows = (page: Page) => page.locator('[data-results] .row');
export const row = (page: Page, title: string) => rows(page).filter({ hasText: title });
export const songSheet = (page: Page) => page.locator('#song-sheet');
export const settingsSheet = (page: Page) => page.locator('#settings-sheet');
export const artistSheet = (page: Page) => page.locator('#artist-sheet');
export const savedCount = (page: Page) => page.locator('[data-saved-count]');

/** Starts the app with these remembered settings (the `sing-k:v1` value), once: a reload keeps what the app saved since. */
export async function seed(page: Page, prefs: unknown): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('seeded', '1');
      }
    },
    ['sing-k:v1', typeof prefs === 'string' ? prefs : JSON.stringify(prefs)] as const,
  );
}

/** Taps on a touch screen, clicks on desktop. */
export async function press(locator: Locator): Promise<void> {
  const touch = await locator.page().evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (touch) await locator.tap();
  else await locator.click();
}

export async function titles(page: Page): Promise<string[]> {
  return page.locator('[data-results] .row-title').allTextContents();
}

export async function typeSearch(page: Page, text: string): Promise<void> {
  await search(page).fill(text);
  await expect(search(page)).toHaveValue(text);
  // Search waits a moment after the last key; the list is ready once it shows this text.
  await expect(page.locator('#content')).toHaveAttribute('data-query', text);
}
