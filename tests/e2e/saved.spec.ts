import { expect, test } from '@playwright/test';
import { artistSheet, press, row, rows, search, songSheet, titles, typeSearch } from './helpers';

test('saving songs from a row and from the sheet; the Saved tab lists them', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page.locator('[data-saved-empty]')).toContainText('Nothing saved');
  await press(page.getByRole('link', { name: 'Search' }));

  await typeSearch(page, 'Flower');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await expect(page.locator('.toast')).toHaveText('Saved');
  await expect(row(page, 'Flower').locator('[data-star]')).toHaveAttribute('aria-pressed', 'true');

  await typeSearch(page, 'Rapids');
  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Save' }));
  await expect(songSheet(page).locator('[data-sheet-star]')).toHaveAttribute('aria-pressed', 'true');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));

  await expect(page.locator('[data-saved-count]')).toHaveText('2');
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page).toHaveURL(/#\/saved$/);
  await expect(search(page)).toBeHidden(); // the Search tab's box is not here; Saved has its own
  await expect(page.getByRole('searchbox', { name: 'Search saved songs' })).toBeVisible();
  expect(await titles(page)).toEqual(['Rapids', 'Flower']);

  await page.reload();
  expect(await titles(page)).toEqual(['Rapids', 'Flower']);

  await press(row(page, 'Flower').getByRole('button', { name: 'Remove Flower' }));
  await expect(page.locator('.toast')).toHaveText('Removed from Saved');
  await expect(rows(page)).toHaveCount(1);

  await press(row(page, 'Rapids').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Saved' }));
  await expect(songSheet(page).locator('[data-sheet-star]')).toHaveAttribute('aria-pressed', 'false');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await expect(page.locator('[data-saved-empty]')).toBeVisible();
  await expect(page.locator('[data-saved-count]')).toBeHidden();
});

test('"Same artist" from the Saved tab opens the artist modal on Artists', async ({ page }) => {
  await page.goto('./');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await press(page.getByRole('link', { name: /Saved/ }));
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(page).toHaveURL(/#\/artists$/);
  await expect(artistSheet(page).locator('#artist-sheet-title')).toHaveText('아이유 (IU)');
});

test('Saved can be searched, so a song is easy to find and remove', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Flower', 'Rapids']) {
    await typeSearch(page, title);
    await press(row(page, title).getByRole('button', { name: `Save ${title}` }));
  }
  await press(page.getByRole('link', { name: /Saved/ }));
  const box = page.getByRole('searchbox', { name: 'Search saved songs' });
  await box.fill('flow');
  await expect(box).toHaveValue('flow');
  await expect.poll(() => titles(page)).toEqual(['Flower']);
  await press(row(page, 'Flower').getByRole('button', { name: 'Remove Flower' }));
  await expect(page.locator('[data-saved-no-match]')).toContainText('No match');
  await box.fill('');
  await expect.poll(() => titles(page)).toEqual(['Rapids']);
});

test('Saved and Recent have the funnel icon and the country button too, and Recent has a search box', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Stray puppy', 'Spring day', 'Z Love song']) {
    await typeSearch(page, title);
    await press(row(page, title).getByRole('button', { name: `Save ${title}` }));
    await press(row(page, title).locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  const country = page.locator('[data-country]:visible');
  for (const tab of [/Saved/, 'Recent']) {
    await press(page.getByRole('link', { name: tab }));
    // Wait until the other tab's header row is gone, or the country button found below could be the old tab's.
    await expect(page.locator(`[data-set="${tab === 'Recent' ? 'top' : 'saved'}"]`)).toBeVisible();
    await expect(page.locator('[data-set]:visible')).toHaveCount(1);
    await expect(page.locator('[data-set]:visible [data-filter]')).toBeVisible();
    await expect(country).toBeVisible();
    expect(await titles(page)).toHaveLength(3);
    // The country button: Z Love song is a Hong Kong song.
    await press(country);
    await press(page.getByRole('listbox', { name: 'Country' }).getByRole('option', { name: 'Hong Kong' }));
    await expect.poll(() => titles(page)).toEqual(['Z Love song']);
    await press(country);
    await press(page.getByRole('listbox', { name: 'Country' }).getByRole('option', { name: 'All countries' }));
    expect(await titles(page)).toHaveLength(3);
  }
  // Recent: a search box over the songs opened here, with a clear button.
  const box = page.getByRole('searchbox', { name: 'Search recent songs' });
  await box.fill('spring');
  await expect.poll(() => titles(page)).toEqual(['Spring day']);
  await box.fill('zzzz');
  await expect(page.locator('[data-top-no-match]')).toContainText('No match');
  await press(page.locator('[data-recent-form] [data-clear]'));
  await expect(box).toHaveValue('');
  expect(await titles(page)).toHaveLength(3);
});

// Saved and Recent search like the Search tab: title and artist, 초성, romanised spellings, kana readings and aliases.
test('Saved and Recent boxes are as smart as Search (title, artist, 초성, romaji, aliases)', async ({ page }) => {
  await page.goto('./');
  const picks = ['Flower', 'Rapids', 'Spring day', 'Z Mystery', 'さくら'];
  for (const title of picks) {
    await typeSearch(page, title);
    await press(row(page, title).getByRole('button', { name: `Save ${title}` }));
    await press(row(page, title).locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  const cases: [string, string[]][] = [
    ['flow', ['Flower']], // song title
    ['rapids', ['Rapids']],
    ['bts', ['Spring day']], // artist
    ['ㅇㅇㅇ', ['Flower', 'Rapids']], // artist initials (초성)
    ['ㄲ', ['Flower']], // title initials
    ['aiyu', ['Flower', 'Rapids']], // romanised artist
    ['sakura', ['さくら']], // kana reading
    ['bangtan boys', ['Spring day']], // an alias of the artist (BTS)
    ['방탄소년단', ['Spring day']],
    ['언노운밴드', ['Flower', 'Rapids', 'Z Mystery']], // an alias of Unknown Band, which lists 아이유 as related (as in Search)
  ];
  for (const [tab, label] of [[/Saved/, 'Search saved songs'], ['Recent', 'Search recent songs']] as const) {
    await press(page.getByRole('link', { name: tab }));
    const box = page.getByRole('searchbox', { name: label });
    await expect(box).toBeVisible();
    for (const [text, want] of cases) {
      await box.fill(text);
      await expect.poll(async () => (await titles(page)).sort(), { message: `${label}: ${text}` }).toEqual([...want].sort());
    }
    // A typo, as in Search, and a query nothing saved matches.
    await box.fill('flowr');
    await expect.poll(() => titles(page), { message: 'typo' }).toEqual(['Flower']);
    await box.fill('zzzzzz');
    await expect(page.locator('[data-saved-no-match], [data-top-no-match]')).toBeVisible();
    await box.fill('');
    await expect.poll(async () => (await titles(page)).length).toBe(picks.length);
  }
});
