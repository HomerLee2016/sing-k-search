import { expect, test } from '@playwright/test';
import { FIXTURE_SONGS, press, rows, titles, typeSearch } from './helpers';

const pager = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Pages' });
const next = (page: import('@playwright/test').Page) => pager(page).getByRole('button', { name: 'Next page' });
const prev = (page: import('@playwright/test').Page) => pager(page).getByRole('button', { name: 'Previous page' });

// The page size follows the window height, so tests read it from the screen. A short window gives
// pages smaller than the fixture song list, so the pager shows.
const TOTAL = FIXTURE_SONGS;
test.beforeEach(async ({ page }) => {
  const width = page.viewportSize()?.width ?? 1280;
  await page.setViewportSize({ width, height: 640 });
});

test('search lists a screenful of songs a page, with next and previous', async ({ page }) => {
  await page.goto('./');
  const size = await rows(page).count();
  expect(size).toBeGreaterThanOrEqual(5);
  expect(size).toBeLessThan(TOTAL);
  const pages = Math.ceil(TOTAL / size);
  await expect(pager(page).getByText(`1 / ${pages}`)).toBeVisible();
  await expect(prev(page)).toBeDisabled();
  const first = await titles(page);

  await press(next(page));
  await expect(pager(page).getByText(`2 / ${pages}`)).toBeVisible();
  expect(await titles(page)).not.toEqual(first);

  await press(prev(page));
  await expect(pager(page).getByText(`1 / ${pages}`)).toBeVisible();
  expect(await titles(page)).toEqual(first);

  for (let i = 1; i < pages; i += 1) await press(next(page));
  await expect(rows(page)).toHaveCount(TOTAL - size * (pages - 1));
  await expect(next(page)).toBeDisabled();
  await expect(prev(page)).toBeFocused();
});

test('a taller window shows more songs a page, and keeps the first song in view', async ({ page }) => {
  await page.goto('./');
  const small = await rows(page).count();
  await press(next(page));
  const firstOnPage2 = (await titles(page))[0];
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1100 });
  await expect.poll(() => rows(page).count()).toBeGreaterThan(small);
  expect(await titles(page)).toContain(firstOnPage2);
});

test('a new search goes back to page 1, and a short list has no pager', async ({ page }) => {
  await page.goto('./');
  await press(next(page));
  await expect(prev(page)).toBeEnabled();
  await typeSearch(page, 'Flower');
  await expect(rows(page)).toHaveCount(1);
  await expect(pager(page)).toHaveCount(0);
  await typeSearch(page, '');
  await expect(prev(page)).toBeDisabled();
});

test('starring a song keeps the page', async ({ page }) => {
  await page.goto('./');
  await press(next(page));
  const at = await pager(page).locator('.pager-at').textContent();
  await press(rows(page).first().locator('[data-star]'));
  await expect(pager(page).locator('.pager-at')).toHaveText(at!);
});

test('the Artists tab uses the same pager, hidden while everything fits', async ({ page }) => {
  await page.goto('./#/artists');
  const count = await page.locator('[data-artists] .row').count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(10);
  await expect(pager(page)).toHaveCount(0);
});

test('the rows and the pager fit one screen on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('./');
  await expect(rows(page).last()).toBeInViewport();
  const nav = await page.locator('.nav').boundingBox();
  const list = await page.locator('[data-results]').boundingBox();
  expect(list!.y + list!.height).toBeLessThanOrEqual(nav!.y);
});

test('search can be sorted by title, artist or number, and a sort starts at page 1', async ({ page }) => {
  await page.goto('./');
  const sort = page.getByRole('group', { name: 'Sort by' });
  await press(next(page));
  await press(sort.getByRole('button', { name: 'Title' }));
  await expect(sort.getByRole('button', { name: 'Title' })).toHaveAttribute('aria-pressed', 'true');
  await expect(prev(page)).toBeDisabled();
  const list = await titles(page);
  expect(list).toEqual([...list].sort((a, b) => a.localeCompare(b, ['ko', 'en'], { numeric: true })));

  await press(sort.getByRole('button', { name: 'Artist' }));
  await expect(sort.getByRole('button', { name: 'Artist' })).toHaveAttribute('aria-pressed', 'true');
  const artists = await page.locator('[data-results] .row-sub').allTextContents();
  expect(artists).toEqual([...artists].sort((a, b) => a.localeCompare(b, ['ko', 'en'], { numeric: true })));

  await press(sort.getByRole('button', { name: 'No.' }));
  const codes = (await page.locator('[data-results] .code').allTextContents()).map((text) => Number(text) || Infinity);
  expect(codes).toEqual([...codes].sort((a, b) => a - b));
  await expect(sort.getByRole('button', { name: 'No.' })).toBeFocused();

  // The sort stays while typing a new search.
  await typeSearch(page, 'Spring');
  await expect(sort.getByRole('button', { name: 'No.' })).toHaveAttribute('aria-pressed', 'true');
});

test('Recent can be sorted, and the Recent sort goes back to last opened first', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Flower', 'Rapids', 'Rapids']) {
    await typeSearch(page, title);
    await press(rows(page).filter({ hasText: title }).locator('[data-open]'));
    await press(page.locator('#song-sheet').getByRole('button', { name: 'Close' }));
  }
  await press(page.getByRole('link', { name: 'Recent' }));
  await press(page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'Title' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Flower', 'Rapids']);
  await press(page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'Recent' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids', 'Flower']);
});

test('the pager stays above the bottom nav on a short window', async ({ page }) => {
  await page.goto('./');
  const nav = await page.locator('.nav').boundingBox();
  const bar = await pager(page).boundingBox();
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(nav!.y + 1);
  await expect(next(page)).toBeInViewport();
});

test('Large text re-fits the page: fewer rows, and the pager still sits above the nav', async ({ page }) => {
  // Tall enough that Medium is well above the smallest page (5 rows).
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 900 });
  await page.goto('./');
  const medium = await rows(page).count();
  await press(page.getByRole('button', { name: 'Settings' }));
  await press(page.locator('#settings-sheet').getByRole('radio', { name: 'Large' }));
  await expect.poll(() => rows(page).count()).toBeLessThan(medium);
  await press(page.locator('#settings-sheet').getByRole('button', { name: 'Close' }));
  const nav = await page.locator('.nav').boundingBox();
  const list = await page.locator('[data-results]').boundingBox();
  const bar = await pager(page).boundingBox();
  expect(list!.y + list!.height).toBeLessThanOrEqual(bar!.y + 1);
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(nav!.y + 1);
});

test('a search with many matches pages through the worker answer, and a sort covers every match', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, '아이유');
  const size = await rows(page).count();
  const first = await titles(page);
  await press(next(page));
  await expect.poll(async () => (await titles(page))[0]).not.toBe(first[0]);
  expect((await titles(page)).length).toBeGreaterThan(0);

  const sort = page.getByRole('group', { name: 'Sort by' });
  await press(sort.getByRole('button', { name: 'Title' }));
  await expect(sort.getByRole('button', { name: 'Title' })).toHaveAttribute('aria-pressed', 'true');
  const sorted = await titles(page);
  expect(sorted).toHaveLength(size);
  expect(sorted).toEqual([...sorted].sort((a, b) => a.localeCompare(b, ['ko', 'en'], { numeric: true })));
  await expect(prev(page)).toBeDisabled();
});
