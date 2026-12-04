# Scripts

## `download_pages.py`: save Namu Wiki pages as HTML

Reads a list of URLs and saves each page's HTML, so the song tables can be parsed offline. Run it on your own computer.
Namu Wiki's bot check blocks cloud machines (plain requests get a 403, a headless browser is stopped), so it was never
tested against the real site from the cloud. This script does not try to get around the check: if it is blocked it says
so and stops.

### Set up (once)

```sh
pip install playwright
```

You do not need `playwright install` if you point `--chrome-path` at your own Edge or Chrome (below).

### Run

TJ pages (Windows, using Edge; change the path if yours is different):

```sh
python scripts/download_pages.py scripts/urls/namu-tj.txt --mode browser --headed --chrome-path "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

KY pages: the same command with `scripts/urls/namu-ky.txt`.

A browser window opens. If a "verify you're human" box shows, click it yourself; the script carries on within a second of the check clearing. It waits at most 30 seconds (`--check-wait 60` for
longer) and then stops with BLOCKED.

Try it small first with `--limit 3`, which saves 3 pages and stops.

### Where the files go

Each run has its own timestamped folder, which holds one folder per page and a progress record:

```
namu-html/run-20261203-211538/
  TJ미디어_노래방 수록 목록_1~999/page.html
  progress.csv        time, status (saved / failed / blocked), folder, url
```

`namu-html/` is in `.gitignore`. Never commit downloaded pages.

### Re-running and batches

- A page already saved is skipped. A failed page is tried again on the next run.
- If a run folder from the last 24 hours exists, the script shows its progress and asks `Continue from it? [Y/n]`.
  Enter or `y` continues it. `n` starts a new timestamped folder (a full refresh).
- `--resume` and `--new` answer that question for you. With no terminal and no flag it continues.
- `--limit 10` saves at most 10 new pages per run, so you can work in batches: run the same command again for the next 10.
- `--start 31` begins at URL number 31 in the list.
- `--out FOLDER` uses exactly that folder (no run folders, no question). `--root FOLDER` changes where the run folders go.

### Options

| Option | Default | Meaning |
| --- | --- | --- |
| `--mode auto\|http\|browser` | `auto` | `http` is a plain request; `browser` uses Playwright; `auto` tries http, then the browser if blocked |
| `--headed` | off | Show the browser window (needed to click the check yourself) |
| `--chrome-path PATH` | none | Use this Edge / Chrome / Chromium program |
| `--check-wait N` | `30` | Most seconds to wait for a bot check to clear |
| `--delay N` | `4` | Seconds to wait between pages (plus a random bit) |
| `--retries N` | `3` | Tries per page, with growing waits |
| `--limit N` | no limit | Stop after N new pages |
| `--start N` | `1` | First URL number to use |

### URL lists

`scripts/urls/namu-tj.txt` and `scripts/urls/namu-ky.txt`: one URL per line, `#` lines are ignored. Each has 100 pages. The
list comes from the page links on the saved Namu Wiki pages themselves (checked 2026-12-04), so the names are real.
The page sizes are not even: TJ runs `1~999`, `1000~1999` ... `10000~10999`, then `11000~12000`, `12001~13000` ...
`99001~99999`; KY runs `101~1000`, `1001~2000` ... `99001~99985`. If Namu Wiki renames a page, it shows up as a failed
URL in `progress.csv`.

## `update-readings.mjs`

Rebuilds `data/hanzi-readings.tsv` from the Unicode Unihan database. Run it rarely. The usage is at the top of the file.
