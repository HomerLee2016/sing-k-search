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

test('Saved has the same header as Search and Artists: search row, menu in the country column, same sort row and list', async ({ page }) => {
  await page.goto('./');
  const search = {
    box: await box(page, '[data-search-form]'),
    country: await box(page, '[data-search-row] [data-country]'),
    sorts: await box(page, '[data-sorts]'),
    sortLead: await box(page, '.sorts-row .lead'),
  };
  await press(page.getByRole('button', { name: /^Save / }).first());
  await press(page.getByRole('link', { name: /Saved/ }));
  await expect(page.locator('[data-saved-form]')).toBeVisible();
  await sameBox(page, await box(page, '[data-saved-form]'), search.box);
  const menu = await box(page, '[data-menu-button]');
  near(menu.x, search.country.x);
  near(menu.y, search.country.y);
  near(menu.width, search.country.width);
  await sameBox(page, await box(page, '[data-sorts]'), search.sorts);
  await sameBox(page, await box(page, '.sorts-row .lead'), search.sortLead);
  const list = await box(page, '[data-results]');
  const gear = await box(page, '[data-open-settings]');
  near(list.x, search.sortLead.x);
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
