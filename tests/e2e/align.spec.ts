import { expect, test, type Page } from '@playwright/test';
import { press, songSheet, row, typeSearch } from './helpers';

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

// Every tab opens with the same "filter set" (funnel, search box, country button) from one builder in app.ts,
// so each part must sit in the same place on every tab. A tap never lands on a moved control.
test('all four tabs share one filter set and the same list column', async ({ page }) => {
  await page.goto('./');
  const parts = (route: string) => ({
    filter: `[data-set="${route}"] [data-filter]`,
    box: `[data-set="${route}"] .search`,
    country: `[data-set="${route}"] [data-country]`,
  });
  const first = { filter: await box(page, parts('search').filter), box: await box(page, parts('search').box), country: await box(page, parts('search').country) };
  const searchTab = { sorts: await box(page, '[data-sorts]'), list: await box(page, '[data-results]') };
  expect(first.filter.x).toBeLessThan(first.box.x); // the funnel is left of the search box, the country button right of it
  expect(first.country.x).toBeGreaterThanOrEqual(first.box.x + first.box.width);
  // Something saved and opened, so Saved and Recent have rows. (Done after measuring Search, which then shows a recent-search chip.)
  await typeSearch(page, 'Flower');
  await press(row(page, 'Flower').getByRole('button', { name: 'Save Flower' }));
  await press(row(page, 'Flower').locator('[data-open]'));
  await press(songSheet(page).getByRole('button', { name: 'Close' }));
  await typeSearch(page, '');
  const header = await box(page, '.top');
  for (const [route, link] of [['artists', 'Artists'], ['top', 'Recent'], ['saved', /Saved/]] as const) {
    await press(page.getByRole('link', { name: link }));
    await expect(page.locator(`[data-set="${route}"]`)).toBeVisible();
    const p = parts(route);
    await sameBox(page, await box(page, p.filter), first.filter);
    await sameBox(page, await box(page, p.box), first.box);
    await sameBox(page, await box(page, p.country), first.country);
    const list = await box(page, '[data-artists], [data-results]');
    near(list.x, searchTab.list.x);
    near(list.width, searchTab.list.width);
    // Search, Artists and Recent also share the sort row; Saved's is a little narrower to make room for its menu.
    if (route !== 'saved') {
      const sorts = await box(page, '[data-sorts]');
      near(sorts.x, searchTab.sorts.x);
      near(sorts.width, searchTab.sorts.width);
      if (route === 'artists') near(sorts.y, searchTab.sorts.y);
    }
    // The set lives in the sticky header, so it does not scroll away.
    const inHeader = await box(page, p.box);
    expect(inHeader.y + inHeader.height).toBeLessThanOrEqual(header.y + header.height + 1);
  }
  // The sort icon sits under the funnel on Search, Artists and Recent.
  await page.goto('./#/artists');
  near((await box(page, '.sorts-row .lead')).x, first.filter.x);
});

test('Saved: the menu button sits under the gear\'s edge at the end of the sort row', async ({ page }) => {
  await page.goto('./');
  await press(page.getByRole('button', { name: /^Save / }).first());
  await press(page.getByRole('link', { name: /Saved/ }));
  const gear = await box(page, '[data-open-settings]');
  const menu = await box(page, '[data-menu-button]');
  expect(menu.x + menu.width).toBeLessThanOrEqual(gear.x + gear.width + 1);
  const sorts = await box(page, '[data-sorts]');
  expect(sorts.x + sorts.width).toBeLessThanOrEqual(menu.x);
  near(menu.y + menu.height / 2, sorts.y + sorts.height / 2);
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

// One rhythm down the screen: the space from the search box to the sort row equals the space from the sort row to the list.
test('the gap from the search box to the sort row equals the gap from the sort row to the list', async ({ page }) => {
  const gaps = async (scope: string) =>
    page.evaluate((root) => {
      const top = (selector: string) => document.querySelector(`${root} ${selector}`)!.getBoundingClientRect();
      const searchBox = [...document.querySelectorAll(`${root} .search input`)].map((el) => el.getBoundingClientRect()).find((box) => box.height > 0)!; // the visible one: other tabs' rows stay in the page, hidden
      const sorts = top('.sorts-row .segments');
      const list = top('.list');
      return { above: Math.round(sorts.top - searchBox.bottom), below: Math.round(list.top - sorts.bottom) };
    }, scope);
  for (const route of ['', '#/artists']) {
    await page.goto(`./${route}`);
    await expect(page.locator('.list .row').first()).toBeVisible();
    const { above, below } = await gaps('body');
    expect(Math.abs(above - below), route || 'search').toBeLessThanOrEqual(1);
  }
  await press(page.locator('[data-artist]').first());
  await expect(page.locator('#artist-sheet .row').first()).toBeVisible();
  const modal = await gaps('#artist-sheet');
  expect(Math.abs(modal.above - modal.below), `artist modal ${JSON.stringify(modal)}`).toBeLessThanOrEqual(1);
});
