import { expect, test, type Page } from '@playwright/test';
import { press, rows, titles } from './helpers';

// Export and Import of Saved songs: the kebab menu, the sheet, and the result of an import.

const id = (title: string) => `${title}\u0000아이유 (iu)`.normalize('NFKC').toLowerCase();

/** Starts the app with these songs already saved (newest first) and optional extra settings. */
async function start(page: Page, saved: string[], extra: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript(
    ({ ids, more }) => {
      if (!localStorage.getItem('sing-k:v1')) localStorage.setItem('sing-k:v1', JSON.stringify({ saved: ids, ...more }));
    },
    { ids: saved.map(id), more: extra },
  );
  await page.goto('./#/saved');
}

const sheet = (page: Page) => page.locator('#transfer-sheet');
const kebab = (page: Page) => page.getByRole('button', { name: 'More actions' });

async function openFrom(page: Page, item: 'Export' | 'Import'): Promise<void> {
  await press(kebab(page));
  await press(page.getByRole('menuitem', { name: item }));
  await expect(sheet(page)).toBeVisible();
}

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const box = await sheet(page).evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(box.scroll).toBeLessThanOrEqual(box.client);
}

test.describe('menu', () => {
  test('the kebab opens a menu with Export and Import, on a full and on an empty Saved tab', async ({ page }) => {
    await start(page, []);
    await expect(page.locator('[data-saved-empty]')).toBeVisible();
    await expect(kebab(page)).toHaveAttribute('aria-expanded', 'false');
    await press(kebab(page));
    await expect(kebab(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('menuitem')).toHaveText(['Export', 'Import']);

    await page.reload();
    await press(kebab(page));
    await expect(page.getByRole('menu', { name: 'Saved actions' })).toBeVisible();
  });

  test('Escape, a tap elsewhere and the arrow keys behave like a menu', async ({ page }) => {
    await start(page, ['Flower', 'Rapids']);
    await expect(rows(page)).toHaveCount(2);
    await kebab(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Export' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Import' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: 'Export' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitem', { name: 'Import' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.getByRole('menuitem', { name: 'Export' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(kebab(page)).toBeFocused();

    await press(kebab(page));
    await page.locator('[data-results]').click({ position: { x: 4, y: 4 }, force: true }).catch(() => undefined);
    await page.mouse.click(2, 300);
    await expect(page.getByRole('menu')).toBeHidden();

    await kebab(page).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('menu')).toBeHidden();
  });
});

test.describe('export', () => {
  test('numbers: pick the machine, see the list, copy it; songs without a number are counted', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await start(page, ['Flower', 'Stray puppy', 'Rapids']);
    await openFrom(page, 'Export');
    await expect(sheet(page).getByRole('heading', { name: 'Export Saved' })).toBeVisible();
    await expect(sheet(page).getByRole('button', { name: 'TJ' })).toHaveAttribute('aria-pressed', 'true');

    await press(sheet(page).getByRole('button', { name: 'Numbers' }));
    await expect(sheet(page).getByLabel('TJ song numbers')).toHaveValue('38767\n35068\n96551');
    await expect(sheet(page).locator('[data-transfer-note]')).toHaveText('3 songs.');

    await press(sheet(page).getByRole('button', { name: 'KY' }));
    await expect(sheet(page).getByLabel('KY song numbers')).toHaveValue('87983\n90564');
    await expect(sheet(page).locator('[data-transfer-note]')).toHaveText('2 songs. 1 left out: no KY number.');

    await press(sheet(page).getByRole('button', { name: 'Copy numbers' }));
    await expect(sheet(page).getByRole('status')).toHaveText('Copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('87983\n90564');
  });

  test('numbers: if copying is not allowed the text is selected for a manual copy', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }));
    await start(page, ['Flower']);
    await openFrom(page, 'Export');
    await press(sheet(page).getByRole('button', { name: 'Numbers' }));
    await press(sheet(page).getByRole('button', { name: 'Copy numbers' }));
    await expect(sheet(page).getByRole('status')).toHaveText('Select the numbers and copy them.');
    await expect(sheet(page).getByLabel('TJ song numbers')).toBeFocused();
  });

  test('file: saves JSON with a version, the machine, and number, title and artist', async ({ page }) => {
    await start(page, ['Flower', 'Stray puppy', 'Rapids']);
    await openFrom(page, 'Export');
    const [download] = await Promise.all([page.waitForEvent('download'), press(sheet(page).getByRole('button', { name: 'Save file' }))]);
    expect(download.suggestedFilename()).toBe('sing-k-saved-tj.json');
    const file = JSON.parse(await (await import('node:fs/promises')).readFile((await download.path())!, 'utf8'));
    expect(file).toEqual({
      app: 'sing-k',
      version: 1,
      machine: 'tj',
      songs: [
        { number: '38767', title: 'Flower', artist: '아이유 (IU)' },
        { number: '35068', title: 'Stray puppy', artist: '아이유 (IU)' },
        { number: '96551', title: 'Rapids', artist: '아이유 (IU)' },
      ],
    });
    await expect(sheet(page).getByRole('status')).toHaveText('Saved sing-k-saved-tj.json');
  });

  test('with nothing to export the actions are off and the sheet says why', async ({ page }) => {
    await start(page, ['Stray puppy']);
    await openFrom(page, 'Export');
    await press(sheet(page).getByRole('button', { name: 'KY' }));
    await expect(sheet(page).locator('[data-transfer-note]')).toHaveText('No KY numbers to export. 1 left out: no KY number.');
    await expect(sheet(page).getByRole('button', { name: 'Save file' })).toBeDisabled();
  });
});

test.describe('import', () => {
  test('paste: adds matches, keeps what was saved, and reports added / already saved / not found', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Import');
    await press(sheet(page).getByRole('button', { name: 'Paste' }));
    await expect(sheet(page).getByRole('button', { name: 'Add to Saved' })).toBeDisabled();
    await sheet(page).getByLabel('TJ song numbers to add').fill('96551, 38767\n99999 abc 12345678');
    await press(sheet(page).getByRole('button', { name: 'Add to Saved' }));

    const result = sheet(page).locator('[data-import-result]');
    await expect(result.locator('div')).toHaveText(['1Added', '1Already saved', '1Not found']);
    await expect(sheet(page).locator('.transfer-note')).toHaveText(['Not found on TJ: 99999.', '2 entries were not a number.']);
    await expect(sheet(page).getByLabel('TJ song numbers to add')).toHaveValue('');
    await expect(page.locator('[data-saved-count]')).toHaveText('2');

    await press(sheet(page).getByRole('button', { name: 'Close' }));
    expect(await titles(page)).toEqual(['Rapids', 'Flower']);
    await expect(kebab(page)).toBeFocused();
    await page.reload();
    expect(await titles(page)).toEqual(['Rapids', 'Flower']);
  });

  test('paste: the chosen machine decides which numbers match', async ({ page }) => {
    await start(page, []);
    await openFrom(page, 'Import');
    await press(sheet(page).getByRole('button', { name: 'KY' }));
    await press(sheet(page).getByRole('button', { name: 'Paste' }));
    await sheet(page).getByLabel('KY song numbers to add').fill('87983 38767');
    await press(sheet(page).getByRole('button', { name: 'Add to Saved' }));
    await expect(sheet(page).locator('[data-import-result] div')).toHaveText(['1Added', '0Already saved', '1Not found']);
    await press(sheet(page).getByRole('button', { name: 'Close' }));
    expect(await titles(page)).toEqual(['Flower']);
  });

  test('paste: nothing usable says so and changes nothing', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Import');
    await press(sheet(page).getByRole('button', { name: 'Paste' }));
    await sheet(page).getByLabel('TJ song numbers to add').fill('hello world');
    await press(sheet(page).getByRole('button', { name: 'Add to Saved' }));
    await expect(sheet(page).locator('.notice')).toHaveText('No numbers found.');
    await expect(page.locator('[data-saved-count]')).toHaveText('1');
  });

  test('paste: a long unknown list is cut with "and N more"', async ({ page }) => {
    await start(page, []);
    await openFrom(page, 'Import');
    await press(sheet(page).getByRole('button', { name: 'Paste' }));
    await sheet(page).getByLabel('TJ song numbers to add').fill('1 2 3 4 5 6 7 8');
    await press(sheet(page).getByRole('button', { name: 'Add to Saved' }));
    await expect(sheet(page).locator('.transfer-note')).toHaveText('Not found on TJ: 1, 2, 3, 4, 5, 6 and 2 more.');
  });

  test('file: loads an export, uses the machine the file names, and adds only what is missing', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Import');
    const body = JSON.stringify({
      app: 'sing-k',
      version: 1,
      machine: 'ky',
      songs: [
        { number: '87983', title: 'x', artist: 'y' },
        { number: '90564', title: 'x', artist: 'y' },
        { number: 1 },
        { title: 'no number' },
      ],
    });
    await sheet(page).getByLabel('Choose a Sing-K file').setInputFiles({ name: 'saved.json', mimeType: 'application/json', buffer: Buffer.from(body) });
    await expect(sheet(page).locator('[data-import-result] div')).toHaveText(['1Added', '1Already saved', '1Not found']);
    await expect(sheet(page).getByRole('button', { name: 'KY' })).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet(page).locator('.transfer-note')).toHaveText(['Not found on KY: 1.', '1 entry was not a number.']);
    await press(sheet(page).getByRole('button', { name: 'Close' }));
    expect(await titles(page)).toEqual(['Rapids', 'Flower']);
  });

  test('file: a round trip from Export gives the same list on an empty phone', async ({ page, browser, contextOptions }) => {
    await start(page, ['Flower', 'Rapids', 'Stray puppy']);
    await openFrom(page, 'Export');
    const [download] = await Promise.all([page.waitForEvent('download'), press(sheet(page).getByRole('button', { name: 'Save file' }))]);
    const path = (await download.path())!;

    const other = await browser.newContext(contextOptions);
    const second = await other.newPage();
    await start(second, []);
    await openFrom(second, 'Import');
    await second.getByLabel('Choose a Sing-K file').setInputFiles(path);
    await expect(sheet(second).locator('[data-import-result] div')).toHaveText(['3Added', '0Already saved', '0Not found']);
    await press(sheet(second).getByRole('button', { name: 'Close' }));
    expect(await titles(second)).toEqual(['Flower', 'Rapids', 'Stray puppy']);
    await other.close();
  });

  test('file: bad files are refused with a plain message and change nothing', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Import');
    const file = sheet(page).getByLabel('Choose a Sing-K file');
    const error = sheet(page).locator('.notice.error');
    const send = (name: string, data: string | Buffer) => file.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(data) });

    await send('a.json', 'not json at all');
    await expect(error).toHaveText('That is not a Sing-K file.');
    await send('b.json', '{"app":"other","version":1}');
    await expect(error).toHaveText('That is not a Sing-K file.');
    await send('c.json', '{"app":"sing-k","version":9,"machine":"tj","songs":[]}');
    await expect(error).toHaveText('That file is from a newer version of Sing-K.');
    await send('d.json', '{"app":"sing-k","version":1,"machine":"zz","songs":[]}');
    await expect(error).toHaveText('The file does not say TJ or KY.');
    await send('e.json', Buffer.alloc(7_000_000, 32));
    await expect(error).toHaveText('That is too big to read.');
    await send('f.json', '{"app":"sing-k","version":1,"machine":"tj","songs":[]}');
    await expect(sheet(page).locator('.notice')).toHaveText('No numbers found.');
    await expect(page.locator('[data-saved-count]')).toHaveText('1');
  });

  test('file: text inside a file is never drawn as HTML', async ({ page }) => {
    await start(page, []);
    await openFrom(page, 'Import');
    const body = JSON.stringify({
      app: 'sing-k',
      version: 1,
      machine: '<img src=x onerror="window.pwned=1">',
      songs: [{ number: '<img src=x onerror="window.pwned=1">', title: '<script>window.pwned=1</script>' }],
    });
    await sheet(page).getByLabel('Choose a Sing-K file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(body) });
    await expect(sheet(page).locator('.notice.error')).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Paste' }).click();
    await sheet(page).getByLabel('TJ song numbers to add').fill('<img src=x onerror="window.pwned=1"> 99999');
    await sheet(page).getByRole('button', { name: 'Add to Saved' }).click();
    await expect(sheet(page).locator('[data-transfer-status]')).toContainText('Not found on TJ: 99999.');
    expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
    await expect(sheet(page).locator('img, script')).toHaveCount(0);
  });
});

test.describe('sheet behaviour', () => {
  for (const [name, close] of [
    ['the Close button', async (page: Page) => press(sheet(page).getByRole('button', { name: 'Close' }))],
    ['Escape', async (page: Page) => page.keyboard.press('Escape')],
    ['a tap on the backdrop', async (page: Page) => page.mouse.click(2, 2)],
  ] as const) {
    test(`closes with ${name} and focus returns to the kebab`, async ({ page }) => {
      await start(page, ['Flower']);
      await openFrom(page, 'Export');
      await expect(sheet(page)).toHaveAttribute('aria-labelledby', 'transfer-title');
      await close(page);
      await expect(sheet(page)).toBeHidden();
      await expect(kebab(page)).toBeFocused();
    });
  }

  test('picking another way keeps focus on the control just used', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Export');
    await sheet(page).getByRole('button', { name: 'Numbers', exact: true }).click();
    await expect(sheet(page).getByRole('button', { name: 'Numbers', exact: true })).toBeFocused();
    await sheet(page).getByRole('button', { name: 'KY' }).click();
    await expect(sheet(page).getByRole('button', { name: 'KY' })).toBeFocused();
  });

  test('moving to another tab closes the sheet', async ({ page }) => {
    await start(page, ['Flower']);
    await openFrom(page, 'Export');
    await page.evaluate(() => (location.hash = '#/top'));
    await expect(sheet(page)).toBeHidden();
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`nothing overflows a 360x640 phone with Large text (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 360, height: 640 });
      await start(page, ['Flower', 'Stray puppy', 'Rapids'], { textSize: 'large' });
      await noSideScroll(page);
      await openFrom(page, 'Export');
      await noSideScroll(page);
      await press(sheet(page).getByRole('button', { name: 'Numbers' }));
      await expect(sheet(page).getByRole('button', { name: 'Copy numbers' })).toBeInViewport();
      await noSideScroll(page);
      await press(sheet(page).getByRole('button', { name: 'Close' }));
      await openFrom(page, 'Import');
      await press(sheet(page).getByRole('button', { name: 'Paste' }));
      await sheet(page).getByLabel('TJ song numbers to add').fill('1 2 3 4 5 6 7 8 38767 96551');
      await press(sheet(page).getByRole('button', { name: 'Add to Saved' }));
      await expect(sheet(page).locator('[data-import-result]')).toBeVisible();
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeInViewport();
      await noSideScroll(page);
    });
  }

  test('the sort row still fits next to the kebab at 360px with Large text', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await start(page, ['Flower', 'Rapids'], { textSize: 'large' });
    await noSideScroll(page);
    const buttons = await page.locator('[data-sorts] button').evaluateAll((els) => els.map((el) => el.scrollWidth <= el.clientWidth + 1));
    expect(buttons).toEqual([true, true, true, true]);
    const k = await kebab(page).boundingBox();
    expect(k!.x + k!.width).toBeLessThanOrEqual(360);
    expect(k!.height).toBeGreaterThanOrEqual(40);
  });
});
