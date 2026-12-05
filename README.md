# Sing-K

> **Disclaimer:** Sing-K is an unofficial, non-commercial fan tool. It is not affiliated with, endorsed by or connected to TJ Media or Keumyoung (KY). Song numbers come from community sources: Namu Wiki and the karaoke-codes project (see Song list sources below) and may be incomplete or out of date, so check the number on the machine or in the official TJ / KY app. Song titles, artist names and trademarks belong to their owners. To request removal or a correction, open an issue at https://github.com/HomerLee2016/sing-k-search/issues. The same text is in the app under Settings.

Find Korean karaoke song numbers fast on your phone. Type a few letters, read the big number, punch it into the TJ (태진) or KY (금영) remote.

- **Search any way:** English title, Korean, half-typed Hangul (`기ㅊ`), first consonants only (초성, `ㄱㅊ`), romanized Korean (`gicha`, any usual spelling: `bingsu` = `bingsoo`), first letters in Latin (`bn` for 봄날), Japanese kana as romaji (`sakura`), Chinese characters by pinyin or Cantonese (`cyx`, `chanyikseon`), Traditional or Simplified, a small typo, or a song number.
- **TJ / KY switch** at the top: every number on screen follows it, and it is remembered.
- **Tap a song** to see its number as large keys, readable across a dark room.
- **Bottom tabs:** Search, Artists (every artist with a song count; tap to see their songs), Recent (the songs you opened on this phone, last opened first), Saved (☆ songs; the ⋮ menu exports them as a JSON file or a list of numbers, and imports them back).
- **Your data stays on your phone:** saved songs, open counts, recent searches and settings are kept in the browser's local storage. No account, no server.
- **Light / Dark / Device** appearance in Settings (Device is the default).
- **Works offline** after the first visit, and can be added to the home screen.

It is a static site: no server, no account, nothing leaves the phone.

## Updating the song list

All songs live in one file: [`data/songs.csv`](data/songs.csv). Edit it on GitHub (pencil icon) or in any spreadsheet app, then open a PR. CI checks the file.

```csv
title,artist_ids,tj,ky,aliases
Take the train,A000123,31874,86349,기차를 타고
Stray puppy,A000123,35068,,
Hold on,A000123;A000456,40001,,
```

| Column | Required | What to put |
|---|---|---|
| `title` | yes | Song title as you want to see it. |
| `artist_ids` | yes | The artist's id from [`data/artists.csv`](data/artists.csv) (`A000123`). A song with several artists lists every id, split by `;`, in credit order. Look the name up in `artists.csv`; if the artist is not there yet, add a line for them first (next free id). |
| `tj` | one of `tj` / `ky` | TJ number, digits only. Leave empty if unknown. |
| `ky` | one of `tj` / `ky` | KY number, digits only. Leave empty if unknown. |
| `aliases` | no | Extra search words, split by `;` (Korean title, English title, nickname). |

Rules:

- The first row must be the header exactly as above.
- A title with a comma goes in double quotes: `"Hello, Goodbye",A000123,12345,,`
- Lines starting with `# ` (hash and a space) are comments. A name that starts with `#`, like `#안녕`, is data.
- A comment `# notice: your text` shows that text in a small box at the top of the app. Delete the line to hide it.
- The same number twice on one machine is an error. The same title + artist on two rows (different numbers) is fine: both show.

### Countries

The flag button filters by country. Two places set it:

- [`data/artists.csv`](data/artists.csv): `artist,country,id`, one line per artist, e.g. `YOASOBI,JP,A001234`. The id is `A` and six digits, unique; it never changes and is never reused (a new artist takes the next free number) (rename the artist freely; the songs stay linked), two artists cannot share a name, and every artist must have at least one song. Use a two-letter code: `KR`, `JP`, `CN`, `HK`, `TW`; any other code (`US`, `GB`, `PH`...) shows under Other.
- An optional sixth column `country` in `songs.csv` (header `title,artist_ids,tj,ky,aliases,country`) for one song that differs from its artist, e.g. a Korean artist's Japanese-language song.

Leave it empty when you do not know: those artists show under All countries only. A song with artists from two countries (`林俊杰;蔡卓妍` = TW + HK) shows under both. A bad id or code, or a repeated id or name, fails the test `data/artists.csv has no mistakes` with its line number; an id in `songs.csv` that is not in `artists.csv` fails `data/songs.csv has no mistakes`.

## Artist aliases

[`data/aliases.csv`](data/aliases.csv): `names,related`, one line per artist or group, e.g. `비스트;B2ST;BEAST;Highlight,윤두준;양요섭`. Split with `;`.

- `names`: every way people write the same artist. Searching any one finds songs under all of them (also on the Artists tab). Spaces, capitals and punctuation do not matter.
- `related` (optional): members or units. Searching the group also lists their songs (matched in the artist only, ranked after the group's own songs). Searching a member does not list the group. At least 2 letters each.
- A name may be on several lines (two artists can share an alias such as `Lisa`): aliases are search hints, never keys. A mistake fails the test `data/aliases.csv has no mistakes` with its line number.

If a row is wrong, the unit test `data/songs.csv has no mistakes` fails and names the line, for example `Line 12: tj "3l874" must be digits only (up to 7).`

## Song list sources

Reference pages (Namu Wiki, CC BY-NC-SA 2.0 KR). Check numbers against these when editing `data/songs.csv`:

- TJ: [TJ미디어/노래방 수록 목록/1~999](https://namu.wiki/w/TJ%EB%AF%B8%EB%94%94%EC%96%B4/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D/1~999)
- KY: [금영엔터테인먼트/노래방 수록 목록/101~1000](https://namu.wiki/w/%EA%B8%88%EC%98%81%EC%97%94%ED%84%B0%ED%85%8C%EC%9D%B8%EB%A8%BC%ED%8A%B8/%EB%85%B8%EB%9E%98%EB%B0%A9%20%EC%88%98%EB%A1%9D%20%EB%AA%A9%EB%A1%9D/101~1000)

KY numbers were also added from the song list of [karaoke-codes](https://github.com/benjiminii/karaoke-codes) by benjiminii (`data/songs.csv`, MIT licence; the notice is in [`data/karaoke-codes.LICENSE.txt`](data/karaoke-codes.LICENSE.txt)). It is built from the kysing.kr catalogue and Namu Wiki. We matched it by title + artist and only filled or appended rows; every clash was left for review (see `docs/ky-outstanding.md`, "kysing cross-check"). Thank you to benjiminii.

Songs 1 to 41000, 42001 to 55000, 56001 to 57000, 59001 to 60000, 62001 to 65000, 66001 to 92000 and 93001 to 99999 on TJ come from the Namu Wiki page "TJ미디어/노래방 수록 목록" (https://namu.wiki/w/TJ미디어/노래방 수록 목록), licensed CC BY-NC-SA 2.0 KR. Those rows have a TJ number and no KY number. Titles are written as on that page (no spaces).

## Run it locally

Needs Node 22.

```sh
npm install
npm run dev          # http://localhost:5173
```

## Tests and checks

Same order as CI (`.github/workflows/tests.yml`, on every PR and every push to `main`):

```sh
npm run typecheck
npm run test:coverage                     # unit tests (Vitest), 100% coverage of src/core
npm run build
npx playwright install --with-deps chromium   # once
npx playwright test                       # browser tests on a phone and a desktop screen
```

`npm run check` runs all four.

## Layout

- `data/songs.csv`: the song list. The build makes it a separate file (`assets/songs-<hash>.csv`) that the app fetches when it starts and keeps for offline use, so the app code stays small however long the list gets.
- `src/core/`: CSV reader, song checks, Hangul helpers, search, saved settings. No DOM; fully unit tested.
- `src/ui/`: the screens in plain TypeScript: `tabs/` (one file per tab), `sheets/` (one per sheet), `components/` (shared pieces), `app.ts` (wiring). `src/styles/`: one CSS file per part. How it fits together and where a change goes: [`docs/architecture.md`](docs/architecture.md).
- `public/`: icons, web manifest, offline service worker, `theme.js` (sets light/dark before first paint).
- `tests/unit/`: Vitest. `tests/e2e/`: Playwright. `tests/fixtures/songs.csv`: the small fixed song list the Playwright tests build with, so they do not change when `data/songs.csv` grows.
- `docs/ui/`: UI rules for this app. [`docs/uiux.md`](docs/uiux.md): UI/UX decisions, the reasons, and lessons learned.

## Hosting (GitHub Pages, free)

`.github/workflows/pages.yml` publishes the app on every push to `main` (it runs the unit tests first, so a broken song list is never published).

One-time setup: repo **Settings > Pages > Build and deployment > Source: GitHub Actions**. The app is then at https://homerlee2016.github.io/sing-k-search/. On a phone, open it and use "Add to Home Screen".

`npm run build` writes a static site to `dist/` with relative paths, so any other static host works too.

## Chinese character readings

Searching Chinese characters by sound uses `data/hanzi-readings.tsv`, made from the Unicode Unihan database (Unicode License v3, text in `data/hanzi-readings.LICENSE.txt`). The build keeps only the characters your songs use. To rebuild the table after a new Unicode release, download Unihan.zip from unicode.org, unzip it, and run `node scripts/update-readings.mjs <folder>`.
