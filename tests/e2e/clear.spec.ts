// Clearing a search box (the X, or backspace to empty) must leave nothing behind: no recent-search chips,
// "No match" message, count, or stale rows, on the first clear and on repeated ones, with a sort and a country chosen.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { press, rows, search, seed, songSheet, typeSearch } from './helpers';

const content = (page: Page) => page.locator('#content');
const sort = (page: Page) => page.getByRole('group', { name: 'Sort by' });
const clearButton = (page: Page) => page.locator('[data-set]:visible [data-clear]');

/** The page area as a person sees it: its text and how many rows it draws. */
async function snapshot(page: Page) {
  return { text: await content(page).innerText(), rows: await rows(page).count() };
}

async function expectNoLeftovers(page: Page, typed: string) {
  await expect(content(page)).not.toContainText(typed);
  await expect(page.locator('.chips, [data-no-results], [data-no-artists], [data-saved-no-match], [data-top-no-match]')).toHaveCount(0);
}

/** Types, clears (X first, then backspace, then X again), and checks the page returns to what it was. */
async function clearsCleanly(page: Page, box: Locator, text: string, noMatch: string, settle: () => Promise<void>) {
  const before = await snapshot(page);
  for (const how of ['x', 'backspace', 'x'] as const) {
    await box.fill(text);
    await settle();
    await box.fill(noMatch);
    await expect(page.locator('[data-no-results], [data-no-artists], [data-saved-no-match], [data-top-no-match]')).toBeVisible();
    if (how === 'x') await press(clearButton(page));
    else await box.fill('');
    await expect(box).toHaveValue('');
    await expect(clearButton(page)).toBeHidden();
    await expectNoLeftovers(page, noMatch);
    await expectNoLeftovers(page, text);
    await expect.poll(() => snapshot(page)).toEqual(before);
  }
}

async function chooseCountry(page: Page, name: string) {
  await press(page.locator('[data-country]:visible'));
  await press(page.getByRole('listbox', { name: 'Country' }).getByRole('option', { name }));
}

test('Search: clearing leaves no recent-search chip, message or stale rows', async ({ page }) => {
  await seed(page, { recent: ['ikura'] });
  await page.goto('./');
  await expect(page.locator('.chip')).toHaveText(['ikura']); // before any typing, the chip is a shortcut
  await typeSearch(page, 'Flower');
  await press(page.locator('[data-results] [data-open]').first());
  await page.keyboard.press('Escape');
  await press(clearButton(page));
  await expect(search(page)).toHaveValue('');
  await expectNoLeftovers(page, 'ikura');

  // With a sort and a country chosen, on the first and repeated clears.
  await press(sort(page).getByRole('button', { name: 'Title' }));
  await chooseCountry(page, 'All countries');
  const before = await snapshot(page);
  for (const how of ['x', 'backspace', 'x'] as const) {
    await typeSearch(page, 'Flower');
    await search(page).fill('zzzzzz');
    await expect(page.locator('[data-no-results]')).toBeVisible();
    if (how === 'x') await press(clearButton(page));
    else await search(page).fill('');
    await expect(page.locator('#content')).toHaveAttribute('data-query', '');
    await expectNoLeftovers(page, 'zzzzzz');
    await expect.poll(() => snapshot(page)).toEqual(before);
  }
});

test('Search: clearing while the answer is still on its way leaves no stale result', async ({ page }) => {
  await page.goto('./');
  await search(page).pressSequentially('rapids');
  await press(clearButton(page));
  await expect(search(page)).toHaveValue('');
  await page.waitForTimeout(600);
  await expect(page.locator('#content')).toHaveAttribute('data-query', '');
  await expectNoLeftovers(page, 'rapids');
  expect(await rows(page).count()).toBeGreaterThan(1);
});

test('Artists: clearing returns the full artist list', async ({ page }) => {
  await page.goto('./#/artists');
  const box = page.getByRole('searchbox', { name: 'Search artists' });
  await press(page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'Songs' }));
  await chooseCountry(page, 'All countries');
  await clearsCleanly(page, box, 'ㅇㅇㅇ', 'zzzzzz', async () => expect(page.locator('[data-artists]')).toBeVisible());
});

test('Saved: clearing returns every saved song', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Stray puppy', 'Spring day']) {
    await typeSearch(page, title);
    await press(page.locator('[data-results] .row', { hasText: title }).getByRole('button', { name: `Save ${title}` }));
  }
  await press(page.getByRole('link', { name: /Saved/ }));
  const box = page.getByRole('searchbox', { name: 'Search saved songs' });
  await press(page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'Title' }));
  await clearsCleanly(page, box, 'spring', 'zzzzzz', async () => expect(rows(page)).toHaveCount(1));
});

test('Recent: clearing returns every recent song', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Stray puppy', 'Spring day']) {
    await typeSearch(page, title);
    await press(page.locator('[data-results] .row', { hasText: title }).locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  await press(page.getByRole('link', { name: 'Recent' }));
  const box = page.getByRole('searchbox', { name: 'Search recent songs' });
  await press(page.getByRole('group', { name: 'Sort by' }).getByRole('button', { name: 'Artist' }));
  await clearsCleanly(page, box, 'spring', 'zzzzzz', async () => expect(rows(page)).toHaveCount(1));
});

test('Artist modal: deleting the text returns the artist\'s songs, and reopening starts empty', async ({ page }) => {
  await page.goto('./#/artists');
  await page.locator('[data-artist]').first().click();
  const sheet = page.getByRole('dialog');
  const box = sheet.getByRole('searchbox');
  const all = await sheet.locator('[data-sheet-results] .row').count();
  for (let round = 0; round < 2; round += 1) {
    await box.fill('zzzzzz');
    await expect(sheet.locator('[data-sheet-results] .row')).toHaveCount(0);
    await box.fill('');
    await expect(sheet.locator('[data-sheet-results] .row')).toHaveCount(all);
    await expect(sheet).not.toContainText('zzzzzz');
  }
  await box.fill('zzzzzz');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await page.locator('[data-artist]').first().click();
  await expect(page.getByRole('dialog').getByRole('searchbox')).toHaveValue('');
  await expect(page.getByRole('dialog').locator('[data-sheet-results] .row')).toHaveCount(all);
});
