// Edge cases for state that several screens share: tabs keep their own place, what is remembered after a reload,
// and what happens when the remembered data is odd. Written before the UI was split into modules, so the split
// can be checked against them.
import { expect, test, type Page } from '@playwright/test';
import { press, row, rows, savedCount, search, seed, songSheet, titles, typeSearch } from './helpers';

const sortButton = (page: Page, name: string) => page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name });

test('the search text, sort and page stay while you look at another tab', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 640 });
  await page.goto('./');
  await typeSearch(page, 'iu');
  await press(sortButton(page, 'Title'));
  await expect.poll(async () => { const t = await titles(page); return t.join() === [...t].sort((a, b) => a.localeCompare(b)).join(); }).toBe(true);
  const first = await titles(page);
  await press(page.getByRole('link', { name: 'Artists' }));
  await expect(search(page)).toBeHidden();
  await press(page.getByRole('link', { name: 'Search' }));
  await expect(search(page)).toHaveValue('iu');
  await expect(sortButton(page, 'Title')).toHaveAttribute('aria-pressed', 'true');
  expect(await titles(page)).toEqual(first);
});

test('each tab keeps its own sort', async ({ page }) => {
  await seed(page, { saved: [] });
  await page.goto('./');
  await press(sortButton(page, 'Artist'));
  await press(page.getByRole('link', { name: 'Artists' }));
  await expect(sortButton(page, 'A–Z')).toHaveAttribute('aria-pressed', 'true');
  await press(sortButton(page, 'Songs'));
  await press(page.getByRole('link', { name: 'Search' }));
  await expect(sortButton(page, 'Artist')).toHaveAttribute('aria-pressed', 'true');
  await press(page.getByRole('link', { name: 'Artists' }));
  await expect(sortButton(page, 'Songs')).toHaveAttribute('aria-pressed', 'true');
});

test('switching TJ / KY sorts by the new machine and keeps the search', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'iu');
  await press(sortButton(page, 'No.'));
  const codes = async () => (await page.locator('[data-results] .code').allTextContents()).filter((code) => code !== '—').map(Number);
  const sorted = async () => {
    const list = await codes();
    return list.length > 1 && list.every((code, i) => i === 0 || list[i - 1] <= code);
  };
  await expect.poll(sorted).toBe(true);
  const tj = await codes();
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await expect(search(page)).toHaveValue('iu');
  await expect.poll(codes).not.toEqual(tj);
  await expect.poll(sorted).toBe(true);
});

test('the funnel follows the machine: songs without a KY number drop out after the switch', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('button', { name: 'Only songs with a number' }));
  await typeSearch(page, 'Stray');
  await expect(row(page, 'Stray puppy')).toHaveCount(1); // it has a TJ number
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await expect(page.locator('[data-no-results]')).toBeVisible(); // no KY number
  await press(page.getByRole('button', { name: 'Only songs with a number' }));
  await expect(row(page, 'Stray puppy')).toHaveCount(1);
});

test('clearing the box while a search is on its way shows every song, not the late answer', async ({ page }) => {
  await page.goto('./');
  const all = await rows(page).count();
  await search(page).fill('Flower');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search(page)).toHaveValue('');
  await expect(search(page)).toBeFocused();
  await expect(page.locator('#content')).toHaveAttribute('data-query', '');
  await page.waitForTimeout(300);
  await expect(rows(page)).toHaveCount(all);
});

test('remembered settings, Saved and Recent survive a reload; saved songs no longer in the list are not counted', async ({ page }) => {
  await seed(page, {
    machine: 'ky',
    theme: 'dark',
    textSize: 'large',
    country: 'JP',
    saved: ['flower\u0000아이유 (iu)', 'gone song\u0000nobody'],
    recent: ['flower'],
    opens: { 'rapids\u0000아이유 (iu)': 3 },
  });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
  await expect(page.getByRole('button', { name: 'KY 금영' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-country]:visible')).toHaveAccessibleName('Country: Japan');
  await expect(savedCount(page)).toHaveText('1');
  await expect(page.getByRole('button', { name: 'flower', exact: true })).toBeVisible(); // recent chip
  // Saved and Recent follow the country button like every list: Japan hides these Korean songs until All countries is chosen.
  await press(page.getByRole('link', { name: 'Saved' }));
  await expect(page.locator('[data-saved-no-match]')).toBeVisible();
  await press(page.locator('[data-country]:visible'));
  await press(page.getByRole('listbox', { name: 'Country' }).getByRole('option', { name: 'All countries' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Flower']);
  await press(page.getByRole('link', { name: 'Recent' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Rapids']);
});

test('broken remembered data falls back to the defaults', async ({ page }) => {
  await seed(page, '{not json');
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'TJ 태진' })).toHaveAttribute('aria-pressed', 'true');
  await expect(savedCount(page)).toBeHidden();
  await expect(page.locator('[data-country]:visible')).toHaveAccessibleName('Country: All countries');
  expect(await rows(page).count()).toBeGreaterThan(0);
});

test('the Saved badge is hidden at zero and counts up and down', async ({ page }) => {
  await page.goto('./');
  await expect(savedCount(page)).toBeHidden();
  await typeSearch(page, 'Flower');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await expect(savedCount(page)).toHaveText('1');
  await expect(page.locator('.toast')).toHaveText('Saved');
  await press(row(page, 'Flower').getByRole('button', { name: 'Remove Flower' }));
  await expect(savedCount(page)).toBeHidden();
  await expect(page.locator('.toast')).toHaveText('Removed from Saved');
});

test('Save on the song sheet updates the star on the row behind it', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'Rapids');
  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Save' }));
  await expect(songSheet(page).getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await expect(row(page, 'Rapids').locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');
});

test('a song opened from Recent or Saved does not add a recent search', async ({ page }) => {
  await seed(page, { saved: ['flower\u0000아이유 (iu)'] });
  await page.goto('./#/saved');
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await press(page.getByRole('link', { name: 'Search' }));
  await expect(page.getByRole('group', { name: 'Recent searches' }).or(page.locator('.chips'))).toHaveCount(0);
});

test('recent searches keep the newest six, newest first, and a chip runs its search', async ({ page }) => {
  await page.goto('./');
  for (const text of ['Flower', 'Rapids', 'So love', 'Hibernation', 'That person', 'You do that', 'Spring day']) {
    await typeSearch(page, text);
    await press(rows(page).first().locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  await press(page.getByRole('button', { name: 'Clear search' }));
  await expect(page.locator('.chip')).toHaveText(['Spring day', 'You do that', 'That person', 'Hibernation', 'So love', 'Rapids']);
  await press(page.locator('.chip', { hasText: 'Hibernation' }));
  await expect(search(page)).toHaveValue('Hibernation');
  await expect(page.locator('#content')).toHaveAttribute('data-query', 'Hibernation');
  expect(await titles(page)).toContain('Hibernation');
  await press(page.getByRole('button', { name: 'Clear search' }));
  await press(page.getByRole('button', { name: 'Clear recent searches' }));
  await expect(page.locator('.chip')).toHaveCount(0);
});

test('moving to another tab closes an open song sheet', async ({ page }) => {
  await page.goto('./');
  await press(rows(page).first().locator('[data-open]'));
  await expect(songSheet(page)).toBeVisible();
  await page.evaluate(() => (location.hash = '#/saved'));
  await expect(songSheet(page)).toBeHidden();
  await expect(page.getByRole('link', { name: 'Saved' })).toHaveAttribute('aria-current', 'page');
});

test('an unknown address shows the Search tab', async ({ page }) => {
  await page.goto('./#/nowhere');
  await expect(search(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search' })).toHaveAttribute('aria-current', 'page');
});

test('saves and counts written under old ids (title + artist, even with an old artist name) move to number ids once', async ({ page }) => {
  // Flower under an old artist spelling, Rapids twice (old id and KY id): two saved songs in the end.
  await seed(page, {
    saved: ['flower\u0000iu(아이유)', 'rapids\u0000아이유 (iu)', 'KY090564'],
    opens: { 'rapids\u0000아이유 (iu)': 2 },
  });
  await page.goto('./');
  await expect(savedCount(page)).toHaveText('2');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('sing-k:v1') ?? '{}'))).toMatchObject({
    saved: ['TJ038767', 'TJ096551'],
    opens: { TJ096551: 2 },
  });
});
