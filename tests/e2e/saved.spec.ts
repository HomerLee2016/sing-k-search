import { expect, test } from '@playwright/test';
import { press, row, rows, search, songSheet, titles, typeSearch } from './helpers';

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

test('"Same artist" from the Saved tab goes back to Search', async ({ page }) => {
  await page.goto('./');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await press(page.getByRole('link', { name: /Saved/ }));
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Same artist' }));
  await expect(page).not.toHaveURL(/saved/);
  await expect(page.getByRole('searchbox')).toHaveValue('아이유 (IU)');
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

test('Saved and Recent have the funnel and the country button too, and Recent has a search box', async ({ page }) => {
  await page.goto('./');
  for (const title of ['Stray puppy', 'Spring day', 'Z Love song']) {
    await typeSearch(page, title);
    await press(row(page, title).getByRole('button', { name: `Save ${title}` }));
    await press(row(page, title).locator('[data-open]'));
    await press(songSheet(page).getByRole('button', { name: 'Close' }));
  }
  const filter = page.getByRole('button', { name: 'Only songs with a number' });
  const country = page.locator('[data-country]:visible');
  for (const tab of [/Saved/, 'Recent']) {
    await press(page.getByRole('link', { name: tab }));
    await expect(filter).toBeVisible();
    await expect(country).toBeVisible();
    expect(await titles(page)).toHaveLength(3);
    // The funnel: Stray puppy and Z Love song have no KY number.
    await press(page.getByRole('button', { name: 'KY' }));
    await press(filter);
    await expect.poll(() => titles(page)).toEqual(['Spring day']); // the Z song has no KY number either
    await press(filter);
    await press(page.getByRole('button', { name: 'TJ' }));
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

test('Artists has the funnel: only songs with a number on the machine count', async ({ page }) => {
  await page.goto('./#/artists');
  const filter = page.getByRole('button', { name: 'Only songs with a number' });
  const iu = page.getByRole('button', { name: /^아이유 \(IU\), \d+ songs$/ });
  const before = await iu.getAttribute('aria-label');
  await press(page.getByRole('button', { name: 'KY' }));
  await press(filter);
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => iu.getAttribute('aria-label')).not.toBe(before);
  await press(filter);
  await press(page.getByRole('button', { name: 'TJ' }));
  await expect.poll(() => iu.getAttribute('aria-label')).toBe(before);
});
