// Saves the HTML of a list of web pages (for example the Namu Wiki TJ / KY song-list pages) so they can be parsed offline.
//
//   node scripts/download-pages.mjs urls.txt [--out namu-html] [--mode auto|http|browser] [--delay 4] [--retries 3] [--headed]
//
// urls.txt: one URL per line; blank lines and lines starting with # are ignored.
// Output: <out>/<name from the URL>/page.html, one folder per URL. A page that is already saved is skipped, so you can
// stop and start again. The default folder `namu-html/` is in .gitignore: never commit downloaded pages.
//
// Modes:
//   http     plain fetch.
//   browser  Playwright (Chromium). With --headed a window opens and keeps its own profile in <out>/.profile: if the
//            site shows a "verify you are human" check, a person clicks it once and the script carries on.
//   auto     (default) try http, and use the browser if http is blocked.
//
// Polite by design: a pause between pages (--delay seconds, plus a random bit), a few retries with growing waits, one
// request at a time. This script does NOT try to get around bot protection (no disguised browser, no solver service).
// If the site blocks it, it says so and stops; a blocked site is a "no" from the site. Then save the pages by hand
// (Ctrl+S in your own browser) as described in docs/data-principles.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};
const valueFlags = new Set(['out', 'mode', 'delay', 'retries']);
const positional = args.filter((a, i) => !a.startsWith('--') && !valueFlags.has((args[i - 1] ?? '').slice(2)));

const listFile = positional[0];
if (!listFile) {
  console.error('Usage: node scripts/download-pages.mjs urls.txt [--out namu-html] [--mode auto|http|browser] [--delay 4] [--retries 3] [--headed]');
  process.exit(1);
}
const outDir = option('out', 'namu-html');
const mode = option('mode', 'auto');
const delaySeconds = Number(option('delay', '4'));
const retries = Number(option('retries', '3'));
const headed = flag('headed');
if (!['auto', 'http', 'browser'].includes(mode)) {
  console.error(`--mode must be auto, http or browser (got "${mode}").`);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const politePause = () => sleep(delaySeconds * 1000 + Math.random() * 1000);

/** A folder name from the URL path, e.g. ".../w/TJ미디어/노래방%20수록%20목록/1~999" -> "TJ미디어_노래방 수록 목록_1~999". */
export function folderName(url) {
  const u = new URL(url);
  let path = u.pathname.replace(/^\/w\//, '').replace(/^\//, '');
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep the raw path
  }
  const name = path.split('/').filter(Boolean).join('_').replace(/[\\:*?"<>|\x00-\x1f]/g, '-').slice(0, 120);
  return name || u.hostname;
}

/** True when the response is the site's bot check rather than the page. */
export function looksBlocked(status, html) {
  if ([403, 429, 503].includes(status)) return true;
  return /Just a moment|cf-chrome-challenge|challenge-platform|cf_chl_|Attention Required/i.test(html.slice(0, 20000));
}

class BlockedError extends Error {}

async function fetchHttp(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': 'sing-k-search/0.1 (personal song-list download script)', 'accept-language': 'ko,en;q=0.8' },
    signal: AbortSignal.timeout(30000),
  });
  const html = await res.text();
  if (looksBlocked(res.status, html)) throw new BlockedError(`HTTP ${res.status}: the site served a bot check`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return html;
}

let browserContext;
async function fetchBrowser(url) {
  if (!browserContext) {
    let chromium;
    try {
      ({ chromium } = await import('playwright'));
    } catch {
      ({ chromium } = await import('@playwright/test'));
    }
    mkdirSync(outDir, { recursive: true });
    browserContext = await chromium.launchPersistentContext(join(outDir, '.profile'), { headless: !headed });
  }
  const page = await browserContext.newPage();
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    // If a check appears, give a person up to 2 minutes (headed) or 20 seconds (headless) to pass it.
    const waitMs = headed ? 120000 : 20000;
    const start = Date.now();
    let html = await page.content();
    while (looksBlocked(res?.status() ?? 200, html) && Date.now() - start < waitMs) {
      if (headed && Date.now() - start < 2000) console.log('  A check is showing. Please complete it in the browser window.');
      await sleep(2000);
      html = await page.content();
      if (!looksBlocked(200, html)) break;
    }
    if (looksBlocked(200, html)) throw new BlockedError('the browser was stopped by the site\'s bot check');
    return html;
  } finally {
    await page.close();
  }
}

async function download(url) {
  const useHttp = mode !== 'browser';
  if (useHttp) {
    try {
      return { html: await fetchHttp(url), how: 'http' };
    } catch (e) {
      if (mode === 'http' || !(e instanceof BlockedError)) throw e;
      console.log(`  http blocked (${e.message}); trying the browser`);
    }
  }
  return { html: await fetchBrowser(url), how: 'browser' };
}

async function main() {
  const urls = readFileSync(listFile, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  console.log(`${urls.length} URLs, saving to ${outDir}/ (mode ${mode}, delay ${delaySeconds}s)`);
  let saved = 0;
  let skipped = 0;
  const failed = [];
  let lastWasRequest = false;

  for (const [i, url] of urls.entries()) {
    const dir = join(outDir, folderName(url));
    const file = join(dir, 'page.html');
    const label = `[${i + 1}/${urls.length}] ${folderName(url)}`;
    if (existsSync(file)) {
      console.log(`${label}: already saved, skipped`);
      skipped++;
      continue;
    }
    if (lastWasRequest) await politePause();
    lastWasRequest = true;

    let done = false;
    for (let attempt = 1; attempt <= retries && !done; attempt++) {
      try {
        const { html, how } = await download(url);
        mkdirSync(dir, { recursive: true });
        writeFileSync(file, html);
        console.log(`${label}: saved (${how}, ${Math.round(html.length / 1024)} KB)`);
        saved++;
        done = true;
      } catch (e) {
        if (e instanceof BlockedError) {
          console.error(`${label}: BLOCKED, ${e.message}.`);
          console.error('The site does not allow automated downloads from here, and this script will not try to get around that.');
          console.error('Options: run with --mode browser --headed on your own computer and complete the check yourself,');
          console.error('or save each page by hand (Ctrl+S in your browser). Stopping so the site is not hit again.');
          await browserContext?.close();
          console.log(`Done so far: ${saved} saved, ${skipped} skipped.`);
          process.exit(2);
        }
        console.error(`${label}: attempt ${attempt}/${retries} failed: ${e.message}`);
        if (attempt < retries) await sleep(delaySeconds * 1000 * 2 ** attempt);
      }
    }
    if (!done) failed.push(url);
  }

  await browserContext?.close();
  console.log(`Done: ${saved} saved, ${skipped} skipped, ${failed.length} failed.`);
  if (failed.length) {
    console.log('Failed URLs (run again to retry just these):');
    for (const u of failed) console.log(`  ${u}`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
