// Edge cases for the sheets and menus that float over a tab: the artist modal, the song sheet over it,
// the country list and the Saved menu together, and text that must never be drawn as HTML.
import { expect, test, type Page } from '@playwright/test';
import { press, row, rows, search, songSheet, titles, typeSearch } from './helpers';

const artistSheet = (page: Page) => page.locator('#artist-sheet');
const savedCount = (page: Page) => page.locator('[data-saved-count]');
const countryButton = (page: Page) => page.locator('[data-country]:visible');
const countryMenu = (page: Page) => page.getByRole('listbox', { name: 'Country' });

async function openArtist(page: Page, name: RegExp): Promise<void> {
  await page.goto('./#/artists');
  await press(page.getByRole('button', { name }));
  await expect(artistSheet(page)).toBeVisible();
}

test('the artist modal opens fresh for each artist: empty box, funnel off, first page', async ({ page }) => {
  await openArtist(page, /^아이유 \(IU\), \d+ songs$/);
  await artistSheet(page).getByRole('searchbox').fill('Flower');
  await expect(artistSheet(page).locator('[data-sheet-results] .row')).toHaveCount(1);
  await press(artistSheet(page).getByRole('button', { name: 'Close' }));
  await press(page.getByRole('button', { name: /^BTS, \d+ songs$/ }));
  await expect(artistSheet(page).locator('h2')).toHaveText('BTS');
  await expect(artistSheet(page).getByRole('searchbox')).toHaveValue('');
  await expect(artistSheet(page).locator('[data-sheet-results] .row-sub')).toHaveText(Array(4).fill('BTS'));
});

test('the artist modal funnel leaves out songs without a number, and follows the machine', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await press(page.getByRole('link', { name: 'Artists' }));
  await press(page.getByRole('button', { name: /^BTS, \d+ songs$/ }));
  const results = artistSheet(page).locator('[data-sheet-results] .row');
  await expect(results).toHaveCount(4);
  const funnel = artistSheet(page).getByRole('button', { name: 'Only songs with a number' });
  await press(funnel);
  await expect(funnel).toHaveAttribute('aria-pressed', 'true');
  await expect(artistSheet(page).locator('[data-sheet-results] .row-title')).toHaveText(['Spring day']); // the only BTS song with a KY number
  await press(funnel);
  await expect(results).toHaveCount(4);
});

test('the artist modal finds songs by 초성 and by number', async ({ page }) => {
  await openArtist(page, /^아이유 \(IU\), \d+ songs$/);
  const box = artistSheet(page).getByRole('searchbox');
  await box.fill('ㄱㅊ');
  await expect(artistSheet(page).locator('[data-sheet-results] .row-title')).toContainText(['Take the train']);
  await box.fill('38767');
  await expect(artistSheet(page).locator('[data-sheet-results] .row-title')).toHaveText(['Flower']);
});

test('a star in the artist modal updates the Saved badge and the list behind it', async ({ page }) => {
  await openArtist(page, /^BTS, \d+ songs$/);
  await press(artistSheet(page).getByRole('button', { name: 'Save Spring day' }));
  await expect(savedCount(page)).toHaveText('1');
  await expect(artistSheet(page).getByRole('button', { name: 'Remove Spring day' })).toHaveAttribute('aria-pressed', 'true');
  await press(artistSheet(page).getByRole('button', { name: 'Close' }));
  await press(page.getByRole('link', { name: 'Saved' }));
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Spring day']);
});

test('a song opened from the artist modal shows its sheet; closing it returns to the modal', async ({ page }) => {
  await openArtist(page, /^BTS, \d+ songs$/);
  await press(artistSheet(page).locator('.row', { hasText: 'Spring day' }).locator('[data-open]'));
  await expect(songSheet(page)).toBeVisible();
  await expect(songSheet(page).locator('.song-title')).toHaveText('Spring day');
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await expect(songSheet(page)).toBeHidden();
  await expect(artistSheet(page)).toBeVisible();
});

test('"Same artist" from the artist modal goes to Search for that artist', async ({ page }) => {
  await openArtist(page, /^BTS, \d+ songs$/);
  await press(artistSheet(page).locator('.row', { hasText: 'Spring day' }).locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(page).toHaveURL(/#\/$/);
  await expect(artistSheet(page)).toBeHidden();
  await expect(search(page)).toHaveValue('BTS');
  await expect(page.locator('#content')).toHaveAttribute('data-query', 'BTS');
  expect(await titles(page)).toContain('Spring day');
});

test('the artist modal closes with Escape and on a tab change', async ({ page }) => {
  await openArtist(page, /^BTS, \d+ songs$/);
  await page.keyboard.press('Escape');
  await expect(artistSheet(page)).toBeHidden();
  await press(page.getByRole('button', { name: /^BTS, \d+ songs$/ }));
  await expect(artistSheet(page)).toBeVisible();
  await page.evaluate(() => (location.hash = '#/top'));
  await expect(artistSheet(page)).toBeHidden();
});

test('typing in the Artists box keeps focus and the text through a redraw', async ({ page }) => {
  await page.goto('./#/artists');
  const box = page.getByRole('searchbox', { name: 'Search artists' });
  await box.click();
  await box.pressSequentially('bt');
  await expect(box).toBeFocused();
  await expect(page.locator('[data-artists] .row-title')).toHaveText(['BTS']);
  // A star tap elsewhere redraws the whole tab; the box keeps what was typed.
  await press(page.getByRole('button', { name: 'KY 금영' }));
  await expect(page.getByRole('searchbox', { name: 'Search artists' })).toHaveValue('bt');
});

test('the country list and the Saved menu never show at the same time', async ({ page }) => {
  await page.goto('./');
  await press(countryButton(page));
  await expect(countryMenu(page)).toBeVisible();
  await press(page.getByRole('link', { name: 'Saved' }));
  await expect(countryMenu(page)).toBeHidden();
  await press(page.getByRole('button', { name: 'More actions' }));
  await expect(page.getByRole('menu', { name: 'Saved actions' })).toBeVisible();
  await expect(countryMenu(page)).toBeHidden();
  await press(page.getByRole('menuitem', { name: 'Export' }));
  await expect(page.locator('#transfer-sheet')).toBeVisible();
});

test('a second tap on the flag closes the list; the other flag button opens it under itself', async ({ page }) => {
  await page.goto('./');
  await press(countryButton(page));
  await expect(countryButton(page)).toHaveAttribute('aria-expanded', 'true');
  await press(countryButton(page));
  await expect(countryMenu(page)).toBeHidden();
  await expect(countryButton(page)).toHaveAttribute('aria-expanded', 'false');

  await press(page.getByRole('link', { name: 'Artists' }));
  const artistsFlag = page.locator('#content [data-country]');
  await press(artistsFlag);
  const flag = (await artistsFlag.boundingBox())!;
  const list = (await countryMenu(page).boundingBox())!;
  expect(list.y).toBeGreaterThanOrEqual(flag.y + flag.height);
  await press(countryMenu(page).getByRole('option', { name: 'Japan' }));
  await expect(artistsFlag).toHaveAccessibleName('Country: Japan');
  await press(page.getByRole('link', { name: 'Search' }));
  await expect(page.locator('[data-search-row] [data-country]')).toHaveAccessibleName('Country: Japan'); // both buttons follow
  await expect(page.locator('[data-results] .row-title')).toHaveText(['Z Idol']);
});

test('picking a country goes back to page 1', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 640 });
  await page.goto('./');
  const pager = page.getByRole('navigation', { name: 'Pages' });
  await press(pager.getByRole('button', { name: 'Next page' }));
  await expect(pager).toContainText(/^\s*‹?\s*2 \//);
  await press(countryButton(page));
  await press(countryMenu(page).getByRole('option', { name: 'Korea' }));
  await expect(pager).toContainText(/1 \//);
});

test('text typed into a search box is never drawn as HTML', async ({ page }) => {
  await page.goto('./');
  const evil = '<img src=x onerror="window.hacked=1">"\'&';
  await typeSearch(page, evil);
  await press(page.getByRole('button', { name: 'Clear search' }));
  await page.goto('./#/artists');
  await page.getByRole('searchbox', { name: 'Search artists' }).fill(evil);
  await press(page.getByRole('button', { name: 'KY 금영' })); // redraw with the text in a value=""
  await expect(page.getByRole('searchbox', { name: 'Search artists' })).toHaveValue(evil);
  await expect(page.locator('#content img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
});

test('a recent search with markup is shown as text and runs as typed', async ({ page }) => {
  const evil = '<b>Flower</b>';
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('sing-k:v1', JSON.stringify({ recent: [value] }));
      sessionStorage.setItem('seeded', '1');
    }
  }, evil);
  await page.goto('./');
  await expect(page.locator('.chip')).toHaveText([evil]);
  await expect(page.locator('.chips b')).toHaveCount(0);
  await press(page.locator('.chip'));
  await expect(search(page)).toHaveValue(evil);
});

test('a notice in the song file shows at the top of Search, as text', async ({ page }) => {
  await page.route('**/assets/songs-*.csv', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/^title,artist/m, '# notice: <i>Updated</i> today\ntitle,artist');
    await route.fulfill({ response, body });
  });
  await page.goto('./');
  await expect(page.locator('[data-notice]')).toHaveText('<i>Updated</i> today');
  await typeSearch(page, 'Flower');
  await expect(page.locator('[data-notice]')).toHaveCount(0);
  expect(await rows(page).count()).toBe(1);
  await expect(row(page, 'Flower')).toBeVisible();
});
