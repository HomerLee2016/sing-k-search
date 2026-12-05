import { expect, test, type Page } from '@playwright/test';
import { press, rows, search, titles, typeSearch } from './helpers';

const button = (page: Page) => page.locator('[data-country]:visible');
const menu = (page: Page) => page.getByRole('listbox', { name: 'Country' });
const option = (page: Page, name: string) => menu(page).getByRole('option', { name });

async function pick(page: Page, name: string): Promise<void> {
  await press(button(page));
  await expect(menu(page)).toBeVisible();
  await press(option(page, name));
  await expect(menu(page)).toBeHidden();
}

test('the flag button sits in the search row and lists flag and country name', async ({ page }) => {
  await page.goto('./');
  const box = (await search(page).boundingBox())!;
  const flagBox = (await button(page).boundingBox())!;
  expect(flagBox.x).toBeGreaterThanOrEqual(box.x + box.width - 1);
  expect(Math.abs(flagBox.y + flagBox.height / 2 - (box.y + box.height / 2))).toBeLessThan(3);
  await expect(button(page)).toHaveAccessibleName('Country: All countries');
  await expect(button(page)).not.toContainText(/\w/); // flag only, no text

  await press(button(page));
  await expect(menu(page).getByRole('option')).toHaveText(['All countries', 'Korea', 'Japan', 'Mainland China', 'Hong Kong', 'Taiwan', 'Other']);
  await expect(option(page, 'All countries')).toHaveAttribute('aria-selected', 'true');
  expect(await menu(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const sheet = (await menu(page).boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(sheet.x).toBeGreaterThanOrEqual(0);
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(viewport.width);
});

test('picking a country filters Search, and All countries removes the filter', async ({ page }) => {
  await page.goto('./');
  await expect(rows(page).first()).toBeVisible();
  await pick(page, 'Taiwan');
  await expect(button(page)).toHaveAccessibleName('Country: Taiwan');
  // Z Duet has two artists, BTS (KR) and Duo Star (TW): it shows under both filters.
  await expect.poll(async () => (await titles(page)).sort()).toEqual(['Z Duet', 'Z Sunny day']);
  await pick(page, 'Hong Kong');
  await expect.poll(() => titles(page)).toEqual(['Z Love song']);
  await pick(page, 'Other');
  await expect.poll(() => titles(page)).toEqual(['Z Yesterday']);

  // A typed search is filtered too.
  await pick(page, 'Japan');
  await typeSearch(page, 'Z Idol');
  await expect.poll(() => titles(page)).toEqual(['Z Idol']);
  await pick(page, 'Mainland China');
  await expect(page.locator('[data-no-results]')).toBeVisible();

  await pick(page, 'All countries');
  await expect.poll(async () => (await titles(page)).includes('Z Idol')).toBe(true);
});

test('songs with no known country only show under All countries', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'Z Mystery');
  await expect.poll(() => titles(page)).toEqual(['Z Mystery']);
  await pick(page, 'Korea');
  await expect(page.locator('[data-no-results]')).toBeVisible();
});

test('every row shows a flag, Korea included, and an unknown country keeps the same space', async ({ page }) => {
  await page.goto('./');
  await typeSearch(page, 'Z Idol');
  await expect(page.locator('[data-results] .row-flag')).toHaveCount(1);
  await expect(page.locator('[data-results] .row-flag')).toHaveAccessibleName('Japan');
  await typeSearch(page, 'Flower');
  await expect(page.locator('[data-results] .row-flag')).toHaveCount(1);
  await expect(page.locator('[data-results] .row-flag')).toHaveAccessibleName('Korea');
  await pick(page, 'Japan');
  await typeSearch(page, 'Z Idol');
  await expect(page.locator('[data-results] .row-flag')).toHaveCount(1); // still drawn when the list is one country, so rows keep one format
  await expect(page.locator('[data-results] .row-flag')).toHaveAccessibleName('Japan');
});

test('every country shows its own flag on its row, in every list that draws flags', async ({ page }) => {
  await page.goto('./');
  const cases: [string, string][] = [['Flower', 'Korea'], ['Z Idol', 'Japan'], ['Z Hello Beijing', 'Mainland China'], ['Z Love song', 'Hong Kong'], ['Z Sunny day', 'Taiwan'], ['Z Yesterday', 'Other']];
  for (const [title, country] of cases) {
    await typeSearch(page, title);
    const flag = page.locator('[data-results] .row', { hasText: title }).locator('.row-flag');
    await expect(flag).toHaveAccessibleName(country);
    await expect(flag.locator('svg.flag')).toBeVisible();
    const box = (await flag.boundingBox())!;
    expect([Math.round(box.width), Math.round(box.height)]).toEqual([17, 12]); // the same size for every country
  }
});

test('Artists rows have a flag in the same place, and the artist names line up', async ({ page }) => {
  await page.goto('./#/artists');
  const flags = page.locator('[data-artists] .row-flag');
  await expect(flags.first()).toBeVisible();
  expect(await flags.count()).toBe(await page.locator('[data-artists] .row').count()); // one slot per artist, blank or not
  await expect(page.locator('[data-artists] .row-flag[role="img"]').first()).toHaveAccessibleName(/./);
  const xs = await page.locator('[data-artists] .row-title').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(xs).size).toBe(1);
  await pick(page, 'Korea');
  await expect(page.locator('[data-artists] .row-flag').first()).toBeVisible(); // same format with a country chosen
  expect(await flags.count()).toBe(await page.locator('[data-artists] .row').count());
  await expect(flags.first()).toHaveAccessibleName('Korea');
});

test('Artists follows the country choice and has its own flag button', async ({ page }) => {
  await page.goto('./#/artists');
  await expect(button(page)).toBeVisible();
  await expect(page.locator('[data-artists] .row-title')).toHaveCount(6); // every artist in the fixture
  await pick(page, 'Taiwan');
  // An artist sits under their own country: Duo Star is TW; BTS (KR) is not listed under Taiwan although they share a song.
  await expect(page.locator('[data-artists] .row-title')).toHaveText(['Duo Star']);
  // The choice carries over to Search and is remembered after a reload.
  await press(page.getByRole('link', { name: 'Search' }));
  await expect(button(page)).toHaveAccessibleName('Country: Taiwan');
  await expect.poll(async () => (await titles(page)).sort()).toEqual(['Z Duet', 'Z Sunny day']);
  await page.reload();
  await expect(button(page)).toHaveAccessibleName('Country: Taiwan');
  await expect.poll(async () => (await titles(page)).sort()).toEqual(['Z Duet', 'Z Sunny day']);
});

test('the list closes on Escape and on a tap outside, and works with the keyboard', async ({ page }) => {
  await page.goto('./');
  await press(button(page));
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(button(page)).toBeFocused();

  await press(button(page));
  await press(page.locator('.brand'));
  await expect(menu(page)).toBeHidden();

  await press(button(page));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(button(page)).toHaveAccessibleName('Country: Korea');
});

test('the flag button stays aligned with the Artists search box and does not overflow', async ({ page }) => {
  for (const hash of ['./', './#/artists']) {
    await page.goto(hash);
    const flagBox = (await button(page).boundingBox())!;
    expect(flagBox.x + flagBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
