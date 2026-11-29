import { expect, test } from '@playwright/test';
import { press, row, rows, search, songSheet, titles, typeSearch } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('lists every song A-Z with no extra text', async ({ page }) => {
  await expect(page.getByRole('list', { name: /All songs \(\d+\)/ })).toBeVisible();
  await expect(page.locator('[data-notice]')).toHaveCount(0);
  const all = await titles(page);
  expect(all.length).toBeGreaterThan(5);
  expect(all).toEqual([...all].sort((a, b) => a.localeCompare(b, ['ko', 'en'], { sensitivity: 'base' })));
});

test('finds songs by English title, Korean alias, initial consonants, romanization and number', async ({ page }) => {
  await typeSearch(page, 'train');
  expect(await titles(page)).toEqual(['Take the train']);

  await typeSearch(page, '기차');
  expect(await titles(page)).toEqual(['Take the train']);

  await typeSearch(page, 'ㄱㅊㄹ');
  expect(await titles(page)).toEqual(['Take the train']);

  await typeSearch(page, 'gichareul');
  expect(await titles(page)).toEqual(['Take the train']);

  await typeSearch(page, '31874');
  expect(await titles(page)).toEqual(['Take the train']);
  await expect(page.getByRole('list', { name: '1 song' })).toBeVisible();
});

test('says "No match" when nothing matches, and the clear button resets the list', async ({ page }) => {
  await typeSearch(page, 'zzzz');
  await expect(page.locator('[data-no-results]')).toContainText('No match');
  await press(page.getByRole('button', { name: 'Clear search' }));
  await expect(search(page)).toHaveValue('');
  await expect(page.getByRole('list', { name: /All songs/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear search' })).toBeHidden();
});

test('the keyboard Search key keeps the results', async ({ page }) => {
  await typeSearch(page, 'flower');
  await search(page).press('Enter');
  expect(await titles(page)).toEqual(['Flower']);
  await expect(search(page)).not.toBeFocused();
});

test('remembers a search once a song is opened, and the chip runs it again', async ({ page }) => {
  await typeSearch(page, 'friday');
  await press(row(page, 'See you on Friday').locator('[data-open]'));
  await expect(songSheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await press(page.getByRole('button', { name: 'Clear search' }));
  const chip = page.getByRole('button', { name: 'friday', exact: true });
  await expect(chip).toBeVisible();
  await press(chip);
  await expect(search(page)).toHaveValue('friday');
  await expect(rows(page)).toHaveCount(1);

  await press(page.getByRole('button', { name: 'Clear search' }));
  await press(page.getByRole('button', { name: 'Clear recent searches' }));
  await expect(chip).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'friday', exact: true })).toBeHidden();
});

test('finds a song by a spelling that sounds alike, and by first letters', async ({ page }) => {
  // Kungttari written the way it is said: tt -> d.
  await typeSearch(page, 'kungdari');
  expect(await titles(page)).toEqual(['Kungttari shabara']);

  // 기차를 타고: first letters of the Korean alias in Latin letters.
  await typeSearch(page, 'gcr');
  expect(await titles(page)).toEqual(['Take the train']);
});

test('the funnel button leaves out songs without a number on the selected machine', async ({ page }) => {
  await page.goto('./');
  const filter = page.getByRole('button', { name: 'Only songs with a number' });
  await typeSearch(page, 'Stray puppy');
  await expect(rows(page)).toHaveCount(1);
  await press(page.getByRole('button', { name: 'KY' }));
  await press(filter);
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-no-results]')).toBeVisible();
  await press(page.getByRole('button', { name: 'TJ' }));
  await expect(rows(page)).toHaveCount(1);
  await press(filter);
  await expect(filter).toHaveAttribute('aria-pressed', 'false');
});

test('the funnel button and the sort icon line up', async ({ page }) => {
  await page.goto('./');
  const filter = await page.getByRole('button', { name: 'Only songs with a number' }).boundingBox();
  const lead = await page.locator('.sorts-row .lead').boundingBox();
  expect(Math.abs(filter!.x - lead!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(filter!.width - lead!.width)).toBeLessThanOrEqual(1);
});

test('the Artists tab lines up like Search: lead column, search box and sort switch share edges', async ({ page }) => {
  await page.goto('./');
  const searchTab = {
    box: await page.locator('[data-search-form]').boundingBox(),
    sorts: await page.locator('[data-sorts]').boundingBox(),
  };
  await page.goto('./#/artists');
  const lead = await page.locator('.artist-search .lead').boundingBox();
  const sortLead = await page.locator('.sorts-row .lead').boundingBox();
  const box = await page.locator('[data-artist-form]').boundingBox();
  const sorts = await page.locator('[data-sorts]').boundingBox();
  expect(Math.abs(lead!.x - sortLead!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(lead!.width - sortLead!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(box!.x - sorts!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(box!.x - searchTab.box!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(box!.width - searchTab.box!.width)).toBeLessThanOrEqual(1);
  expect(sorts!.y).toBeGreaterThan(box!.y + box!.height - 1); // the sort row sits below the search box
  expect(Math.abs(sorts!.width - searchTab.sorts!.width)).toBeLessThanOrEqual(1);
});

test('finds Chinese characters, kana and a Hangul alias by how they are typed', async ({ page }) => {
  // 陳奕迅 by Mandarin pinyin initials, by Cantonese (Eason Chan's own spelling) and by the Simplified form.
  await typeSearch(page, 'cyx');
  expect(await titles(page)).toEqual(['十年']);
  await typeSearch(page, 'chanyikseon');
  expect(await titles(page)).toEqual(['十年']);
  await typeSearch(page, '陈奕迅');
  expect(await titles(page)).toEqual(['十年']);

  // さくら by romaji, and by the katakana spelling.
  await typeSearch(page, 'sakura');
  expect(await titles(page)).toEqual(['さくら']);
  await typeSearch(page, 'サクラ');
  expect(await titles(page)).toEqual(['さくら']);
});

test('still finds the song when one letter is wrong', async ({ page }) => {
  await typeSearch(page, 'shabra');
  expect(await titles(page)).toEqual(['Kungttari shabara']);
});

test('an artist alias finds the same artist, and a related artist ranks after it', async ({ page }) => {
  await page.goto('./');
  // 방탄소년단 is not in any song; the alias list says it is BTS.
  await typeSearch(page, '방탄소년단');
  expect((await titles(page)).length).toBeGreaterThanOrEqual(4);
  await expect(row(page, 'BTS').first()).toBeVisible();
  await typeSearch(page, 'bangtan boys');
  await expect(row(page, 'BTS').first()).toBeVisible();
  // Unknown Band is listed with 아이유 as a related artist: the band first, then 아이유's songs.
  await typeSearch(page, '언노운밴드');
  const found = await titles(page);
  expect(found.length).toBeGreaterThan(2);
  await expect(rows(page).first()).toContainText('Unknown Band');
  await expect(rows(page).last()).toContainText('아이유 (IU)');
});
