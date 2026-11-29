import { expect, test, type Page } from '@playwright/test';
import { press } from './helpers';

type Box = { x: number; y: number; width: number; height: number };
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(1);

async function box(page: Page, selector: string): Promise<Box> {
  const found = await page.locator(selector).first().boundingBox();
  expect(found, selector).not.toBeNull();
  return found!;
}

async function sameBox(page: Page, a: Box, b: Box) {
  void page;
  near(a.x, b.x);
  near(a.y, b.y);
  near(a.width, b.width);
  near(a.height, b.height);
}

// The same parts must sit in the same place on every tab that has them, so a tap never lands on a moved control.
test('Search and Artists share one header: search row, country button, sort row and list start in the same places', async ({ page }) => {
  await page.goto('./');
  const search = {
    box: await box(page, '[data-search-form]'),
    country: await box(page, '[data-search-row] [data-country]'),
    sortLead: await box(page, '.sorts-row .lead'),
    sorts: await box(page, '[data-sorts]'),
    list: await box(page, '[data-results]'),
    row: await box(page, '[data-results] .row'),
  };
  await page.goto('./#/artists');
  await sameBox(page, await box(page, '[data-artist-form]'), search.box);
  await sameBox(page, await box(page, '[data-artist-row] [data-country]'), search.country);
  await sameBox(page, await box(page, '.sorts-row .lead'), search.sortLead);
  await sameBox(page, await box(page, '[data-sorts]'), search.sorts);
  const list = await box(page, '[data-artists]');
  near(list.x, search.list.x);
  near(list.y, search.list.y);
  near(list.width, search.list.width);
  const row = await box(page, '[data-artists] .row');
  near(row.x, search.row.x);
  near(row.height, search.row.height);
  // The search row sits in the sticky header on both tabs, so it does not scroll away.
  const header = await box(page, '.top');
  expect(search.box.y + search.box.height).toBeLessThanOrEqual(header.y + header.height);
  expect((await box(page, '[data-artist-form]')).y + search.box.height).toBeLessThanOrEqual(header.y + header.height);
});

test('Saved keeps the same edges: the menu button sits under the gear, the sort row ends one column before it', async ({ page }) => {
  await page.goto('./');
  const lead = await box(page, '.sorts-row .lead');
  const country = await box(page, '[data-search-row] [data-country]');
  const searchBox = await box(page, '[data-search-form]');
  await press(page.getByRole('button', { name: /^Save / }).first());
  await press(page.getByRole('link', { name: /Saved/ }));
  const gear = await box(page, '[data-open-settings]');
  const menu = await box(page, '[data-menu-button]');
  near(menu.x + menu.width, gear.x + gear.width);
  near(menu.x, country.x);
  near((await box(page, '.sorts-row .lead')).x, lead.x);
  const sorts = await box(page, '[data-sorts]');
  expect(sorts.x + sorts.width).toBeLessThanOrEqual(menu.x); // ends before the menu column, never under it
  expect(Math.abs(sorts.x + sorts.width - (searchBox.x + searchBox.width))).toBeLessThanOrEqual(5);
  expect(sorts.x).toBeLessThan(searchBox.x + 1); // the narrower icon column gives the four sort words room
  const list = await box(page, '[data-results]');
  near(list.x, lead.x);
  near(list.x + list.width, gear.x + gear.width);
});

test('Sheets and the artist modal use the same side gutter', async ({ page }) => {
  await page.goto('./#/artists');
  await press(page.locator('[data-artist]').first());
  const modal = page.locator('#artist-sheet');
  await expect(modal).toBeVisible();
  const dialog = await box(page, '#artist-sheet');
  const list = await box(page, '#artist-sheet [data-sheet-results]');
  const gutter = list.x - dialog.x;
  near(dialog.x + dialog.width - (list.x + list.width), gutter);
  await press(modal.getByRole('button', { name: 'Close' }));

  await press(page.getByRole('button', { name: 'Settings' }));
  await expect(page.locator('#settings-sheet')).toBeVisible();
  const settings = await box(page, '#settings-sheet');
  near((await box(page, '#settings-sheet .tile')).x - settings.x, gutter);
});
