import { expect, type Locator, type Page } from '@playwright/test';

export const search = (page: Page) => page.getByRole('searchbox', { name: 'Search songs' });
export const rows = (page: Page) => page.locator('[data-results] .row');
export const row = (page: Page, title: string) => rows(page).filter({ hasText: title });
export const songSheet = (page: Page) => page.locator('#song-sheet');
export const settingsSheet = (page: Page) => page.locator('#settings-sheet');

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
