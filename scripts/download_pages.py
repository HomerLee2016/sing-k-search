"""Save the HTML of a list of web pages (e.g. the Namu Wiki TJ / KY song-list pages) so they can be parsed offline.

    python scripts/download_pages.py scripts/urls/namu-tj.txt [--root namu-html] [--mode auto|http|browser]
                                     [--delay 4] [--retries 3] [--headed] [--limit 10] [--start 1]

urls file: one URL per line; blank lines and lines starting with # are ignored. Instead of a file you can give one or more
URLs directly: python scripts/download_pages.py "https://namu.wiki/w/back%20number/..." (the arguments that start with
http:// or https:// are the pages to save).
Output: each run has its own timestamped folder, `namu-html/run-YYYYMMDD-HHMMSS/`, holding <name from the URL>/page.html
(one folder per URL) and progress.csv. `namu-html/` is in .gitignore: never commit downloaded pages.

Continuing: if a run folder from the last 24 hours exists, the script shows its progress and asks whether to continue
it (Enter or y) or start a new run folder (n). `--resume` / `--new` answer for you (for scripts). Without a terminal and
without either flag it continues. `--out FOLDER` skips all this and uses exactly that folder.

Re-runnable, in batches: every result is written to <out>/progress.csv (time, status, folder, url), and a page already
saved is skipped. So run it as often as you like. `--limit 10` saves at most 10 NEW pages and then stops (batch 1, 2, 3
...); `--start 31` begins at line 31 of the list (counting URLs only). Failed pages are retried on the next run.

Modes:
  http     plain request (standard library only).
  browser  Playwright Chromium (pip install playwright; playwright install chromium). With --headed a window opens
           and keeps its own profile in <root>/.profile (outside the run folders, so a run folder is safe to zip):
           if the site shows a "verify you are human" check, a person
           clicks it and the script carries on within a second (it waits up to --check-wait seconds, default 30).
  auto     (default) try http, and use the browser if http is blocked.

Polite by design: a pause between pages (--delay seconds plus a random bit), retries with growing waits, one request
at a time. It does NOT try to get around bot protection (no disguised browser, no solver service). If the site blocks
it, the script says so and stops. Then save the pages by hand (Ctrl+S), see docs/data-principles.md.
"""

import argparse
import csv
import datetime
import random
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import unquote, urlparse

# Markers of Cloudflare's check page. NOT "challenge-platform": Cloudflare puts that script link on normal pages too
# (it is in the real Namu Wiki pages), so it made good pages look blocked.
BLOCK_MARKERS = re.compile(r"<title>\s*(Just a moment|Attention Required)|cf-chrome-challenge|cf_chl_opt|id=\"challenge-form\"", re.I)


class Blocked(Exception):
    """The site served a bot check instead of the page."""


def folder_name(url: str) -> str:
    """'.../w/TJ미디어/노래방%20수록%20목록/1~999' -> 'TJ미디어_노래방 수록 목록_1~999'."""
    parsed = urlparse(url)
    path = unquote(re.sub(r"^/(w/)?", "", parsed.path))
    name = "_".join(p for p in path.split("/") if p)
    name = re.sub(r'[\\:*?"<>|\x00-\x1f]', "-", name)[:120]
    return name or parsed.netloc


def looks_blocked(status: int, html: str) -> bool:
    return status in (403, 429, 503) or bool(BLOCK_MARKERS.search(html[:20000]))


def fetch_http(url: str) -> str:
    req = urllib.request.Request(url, headers={
        "User-Agent": "sing-k-search/0.1 (personal song-list download script)",
        "Accept-Language": "ko,en;q=0.8",
    })
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            status, html = res.status, res.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        status, html = e.code, e.read().decode("utf-8", "replace")
    if looks_blocked(status, html):
        raise Blocked(f"HTTP {status}: the site served a bot check")
    if status != 200:
        raise RuntimeError(f"HTTP {status}")
    return html


class Browser:
    def __init__(self, profile: Path, headed: bool, chrome_path: str | None = None, check_wait: int = 30):
        from playwright.sync_api import sync_playwright  # imported late: only browser mode needs it

        self.headed = headed
        self.check_wait = check_wait
        self._pw = sync_playwright().start()
        profile.mkdir(parents=True, exist_ok=True)
        try:
            self.context = self._pw.chromium.launch_persistent_context(
                str(profile), headless=not headed, executable_path=chrome_path)
        except Exception:
            self._pw.stop()  # otherwise the next attempt fails with "Sync API inside the asyncio loop"
            raise

    def fetch(self, url: str) -> str:
        page = self.context.new_page()
        try:
            res = page.goto(url, wait_until="domcontentloaded", timeout=45000)
            status = res.status if res else 200
            html = page.content()
            # If a check shows, wait up to check_wait seconds for it to clear (a person clicks it; usually about 5 seconds).
            deadline = time.time() + self.check_wait
            told = False
            while looks_blocked(status, html) and time.time() < deadline:
                if self.headed and not told:
                    print("  A check is showing. Please complete it in the browser window.")
                    told = True
                time.sleep(1)
                status = 200  # the status belongs to the first load; judge by the page text from now on
                html = page.content()
            if looks_blocked(status, html):
                raise Blocked("the browser was stopped by the site's bot check")
            return html
        finally:
            page.close()

    def close(self):
        self.context.close()
        self._pw.stop()


def find_recent_run(root: Path, hours: int = 24):
    """The newest run-* folder under root made in the last `hours`, or None."""
    cutoff = time.time() - hours * 3600
    runs = sorted((d for d in root.glob("run-*") if d.is_dir() and d.stat().st_mtime >= cutoff),
                  key=lambda d: d.stat().st_mtime, reverse=True)
    return runs[0] if runs else None


def saved_count(run: Path, urls: list) -> int:
    return sum(1 for u in urls if (run / folder_name(u) / "page.html").exists())


def choose_out(args, urls: list) -> Path:
    if args.out:
        return Path(args.out)
    root = Path(args.root)
    new_run = root / ("run-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S"))
    recent = None if args.new else find_recent_run(root)
    if recent is None:
        return new_run
    done = saved_count(recent, urls)
    age = int((time.time() - recent.stat().st_mtime) / 60)
    print(f"Found a run from {age} min ago: {recent} ({done} of {len(urls)} pages saved).")
    if args.resume or not sys.stdin.isatty():
        print("Continuing it.")
        return recent
    answer = input("Continue from it? [Y/n] ").strip().lower()
    return new_run if answer.startswith("n") else recent


def main() -> int:
    ap = argparse.ArgumentParser(description="Save the HTML of each URL in a list.")
    ap.add_argument("urls_file", nargs="+", help="a text file of URLs, or one or more URLs")
    ap.add_argument("--root", default="namu-html", help="folder that holds the timestamped run folders")
    ap.add_argument("--out", help="use exactly this folder (no run folders, no question)")
    ap.add_argument("--resume", action="store_true", help="continue the run from the last 24 hours without asking")
    ap.add_argument("--new", action="store_true", help="start a new run folder without asking")
    ap.add_argument("--mode", choices=["auto", "http", "browser"], default="auto")
    ap.add_argument("--delay", type=float, default=4.0, help="seconds between pages")
    ap.add_argument("--retries", type=int, default=3)
    ap.add_argument("--limit", type=int, default=0, help="stop after saving this many new pages (0 = no limit)")
    ap.add_argument("--start", type=int, default=1, help="begin at this URL number in the list (1 = first)")
    ap.add_argument("--check-wait", type=int, default=30, help="seconds to wait for a bot check to clear (default 30)")
    ap.add_argument("--chrome-path", help="use this Chrome/Chromium/Edge program instead of the one Playwright installs")
    ap.add_argument("--headed", action="store_true", help="show the browser window (browser mode)")
    args = ap.parse_args()

    urls = []
    for item in args.urls_file:
        if re.match(r"https?://", item):
            urls.append(item)
        else:
            urls += [l.strip() for l in Path(item).read_text(encoding="utf-8").splitlines()
                     if l.strip() and not l.strip().startswith("#")]
    out = choose_out(args, urls)
    progress = out / "progress.csv"
    # The browser profile (cookies, so a passed check is remembered) lives once under --root, NOT inside a run folder:
    # a run folder is safe to zip and share, a profile is not.
    profile_dir = (Path(args.root) if not args.out else out.parent) / ".profile"

    def record(status: str, name: str, url: str) -> None:
        out.mkdir(parents=True, exist_ok=True)
        new = not progress.exists()
        with progress.open("a", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            if new:
                w.writerow(["time", "status", "folder", "url"])
            w.writerow([datetime.datetime.now().isoformat(timespec="seconds"), status, name, url])

    print(f"{len(urls)} URLs, saving to {out}/ (mode {args.mode}, delay {args.delay}s)")

    browser = None

    def download(url: str):
        nonlocal browser
        if args.mode != "browser":
            try:
                return fetch_http(url), "http"
            except Blocked as e:
                if args.mode == "http":
                    raise
                print(f"  http blocked ({e}); trying the browser")
        if browser is None:
            browser = Browser(profile_dir, args.headed, args.chrome_path, args.check_wait)
        return browser.fetch(url), "browser"

    saved = skipped = 0
    failed = []
    requested = False
    try:
        for i, url in enumerate(urls, 1):
            if i < args.start:
                continue
            if args.limit and saved >= args.limit:
                print(f"Batch limit of {args.limit} reached; run again for the next batch.")
                break
            name = folder_name(url)
            target = out / name / "page.html"
            label = f"[{i}/{len(urls)}] {name}"
            if target.exists():
                print(f"{label}: already saved, skipped")
                skipped += 1
                continue
            if requested:
                time.sleep(args.delay + random.random())
            requested = True
            for attempt in range(1, args.retries + 1):
                try:
                    html, how = download(url)
                except Blocked as e:
                    record("blocked", name, url)
                    print(f"{label}: BLOCKED, {e}.")
                    print("The site does not allow automated downloads from here, and this script will not try to get around that.")
                    print("Options: run with --mode browser --headed on your own computer and complete the check yourself,")
                    print("or save each page by hand (Ctrl+S in your browser). Stopping so the site is not hit again.")
                    print(f"Done so far: {saved} saved, {skipped} skipped.")
                    return 2
                except Exception as e:  # network error, HTTP 404, timeout
                    print(f"{label}: attempt {attempt}/{args.retries} failed: {e}")
                    if attempt < args.retries:
                        time.sleep(args.delay * 2 ** attempt)
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(html, encoding="utf-8")
                record("saved", name, url)
                print(f"{label}: saved ({how}, {len(html) // 1024} KB)")
                saved += 1
                break
            else:
                record("failed", name, url)
                failed.append(url)
    finally:
        if browser:
            browser.close()

    print(f"Done: {saved} saved, {skipped} skipped, {len(failed)} failed.")
    if failed:
        print("Failed URLs (run again to retry just these):")
        for u in failed:
            print(f"  {u}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
