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

The same command works for each URL list. Change only the file name (`scripts/urls/namu-tj.txt` above):

| Pages | URL list | How many |
| --- | --- | --- |
| TJ number lists | `scripts/urls/namu-tj.txt` | 100 |
| KY number lists | `scripts/urls/namu-ky.txt` | 100 |
| Per-artist pages (Korean, J-pop, Western, themes) | `scripts/urls/namu-artist-pages.txt` | 247 |

For example, the artist pages, 5 at a time as a test:

```sh
python scripts/download_pages.py scripts/urls/namu-artist-pages.txt --mode browser --headed --limit 5 --chrome-path "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

A single page (or a few): give the URL instead of a file. Use quotes:

```sh
python scripts/download_pages.py "https://namu.wiki/w/back%20number/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D" --mode browser --headed --chrome-path "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

Then read what you saved with `python scripts/extract_songs.py` (see below).

A browser window opens. If a "verify you're human" box shows, click it yourself; the script carries on within a second of the check clearing. It waits at most 30 seconds (`--check-wait 60` for
longer) and then stops with BLOCKED.

Try it small first with `--limit 3`, which saves 3 pages and stops.

### Where the files go

Each run has its own timestamped folder, which holds one folder per page and a progress record:

```
namu-html/
  .profile/           the browser's own data (cookies). Private: never zip, upload or share it
  run-20261203-211538/
    TJ미디어_노래방 수록 목록_1~999/page.html
    progress.csv      time, status (saved / failed / blocked), folder, url
```

The browser profile is stored once under `namu-html/`, not inside a run folder. A run folder is safe to zip and share.
A check you passed is remembered between runs.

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

`scripts/urls/namu-artist-pages.txt`: 247 per-artist pages (`<artist>/노래방 수록 목록`, from 2NE1 to 경기민요: Korean, J-pop,
Western and others), taken from the links on the saved page "한국 음악/노래방 수록 목록". The index pages "노래방 수록 목록" and
"노래방 수록 목록/미국" list more artists and are not in the list yet. Run it the same way. `extract_songs.py` reads them too (`source` = `artist`).

## `extract_songs.py`: boil the saved pages down to one small CSV

A saved page is 1 to 2 MB, but only about 35 KB of it is song text (the rest is page code). This script reads the saved
pages and writes just the songs, so you can check them and send a small file (about 50 KB per page) instead of the pages.
It needs only Python, no extra packages.

```sh
python scripts/extract_songs.py namu-html/run-20261204-230808 namu-html/run-20261204-232546
```

Give one or more run folders (for example a TJ run, a KY run and an artist-pages run), or any folder or `.html` file you
saved by hand with Ctrl+S. File names do not matter: the script finds the page's own address (its Namu Wiki page name)
inside the HTML and picks the right reader. Browser asset folders (`..._files`) are skipped. With none, it uses the newest
run folder. Output goes to `namu-html/extracted-<time>.csv` (change with `--out`), with a `.report.txt` beside it.

Three kinds of page, told apart by the page's own address and shown in the `source` column:

| `source` | Pages | How the rows are read |
| --- | --- | --- |
| `tj`, `ky` | The number lists (`TJ미디어_...`, `금영엔터테인먼트_...`) | Rows start with the song number, then title, artist, sheet and note. `tj` or `ky` is filled, the other is empty. |
| `artist` | One artist's page (`back number_노래방 수록 목록`) | A table with the header `곡 제목`, `TJ`, `금영` (and sometimes `앨범`). Both numbers are on one row. The artist is the page name. |

CSV columns: `source`, `page` (the range such as `1001~2000`, or the artist page name), `artist`, `title`, `tj`, `ky`,
`album`, `sheet`, `note`.

- **Number lists:** the 4th column goes to `sheet` (`악보` or empty), the 5th to `note` (a date, a note, or a footnote like `[1]`).
- **Artist pages:** cells that span several rows or columns (the album, or an `X` over both numbers) are expanded, so each
  song gets its album and numbers. `X`, `XXX` and `-` mean "not on that machine" and are left empty. `note` holds the
  machine markers (`tj:ⓗ` = only on newer TJ machines, `ky:ⓢ` = only on LiVEN / KMS-Q500R) and any extra column. A song with no
  number on either machine is counted in the report, not written. The artist is the page name as it is on Namu Wiki, for
  example `비스트(아이돌)`, so it must be mapped to the artist spelling in `songs.csv` before importing.
  The reader copes with what the first 21 artist pages showed: header names `곡 제목` / `곡명`, `TJ` / `TJ(태진)`, `금영`;
  an album column, or heading rows (one cell across the table) that name the album of the songs below; a `가수` column
  (then it is the row's artist); a title cell that spans two columns, whose second half is kept in `note`; extra notes
  next to a number (`48183 여자키`, `59015[LIVE]`, `19974 (-1)`, `ⓗ`, `♪`, `🎬`, leaked markup like `<colbgcolor=#ffcccc>`).
  Two numbers in one cell (`37076🎬/62310♪`) become two rows, the second marked `another TJ number for the row above`.
- **Total check:** each `총 수록곡 수` row is compared with the songs read since the previous total row. A difference is
  flagged `CHECK` in the report. A song listed twice with different numbers is counted either way. Known cases: B1A4 has a row
  with no number cells on the page itself, so the page's total is 1 higher than what can be read; Apink's page total is 1 lower than
  the titles read.
- **Pages with no readable table** are listed as "no song table found" and write no rows. A2O is an index of sub-pages.
- **One number column is enough:** a table with `곡 제목` and only `TJ` (or only `금영`) is read; the other number stays empty.
  BADVILLAIN's page is like this (3 songs).
- Rows whose title and artist are `-` are empty number slots. They are counted in the report, not written. Text is kept as on
  the page.
- The report lists, per page: songs found, empty slots, numbers missing from the page, rows with an unexpected number of
  columns, numbers outside the page's range, and a number that has two songs.

Checked on your saved pages: the 18 TJ / KY pages give the same 17,366 rows as before. On BEAST the script finds 48 TJ and
43 KY numbers, which are the totals the page itself shows (`총 수록곡 수`). back number gives 26 TJ and 15 KY.

A page with no song table (for example an index page of links) is listed in the report as "no song table found".

It does not touch `data/songs.csv`. Merging into it follows `docs/data-principles.md`.

## `update-readings.mjs`

Rebuilds `data/hanzi-readings.tsv` from the Unicode Unihan database. Run it rarely. The usage is at the top of the file.
