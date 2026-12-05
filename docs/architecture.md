# Sing-K architecture

How the code is split, what each part may use, and where a change goes. The rules at the bottom are checked by
`tests/unit/architecture.test.ts` and `tests/unit/styles.test.ts`, so a shortcut fails CI with the file named.

The goal is that two features built at the same time touch different files: a new tab, sheet or control is a new
file plus one line in `src/ui/app.ts`, not edits inside a long shared function.

## Layers

```
data/*.csv ─► src/main.ts ─► src/ui/app.ts ─► tabs/ · sheets/ ─► components/ ─► src/core/
                                    │                                              ▲
                                    └── search-client.ts ─► worker/search.worker.ts ┘
```

| Folder | What it holds | May use |
|---|---|---|
| `src/core/` | Pure logic: CSV, songs, artists (`artists.ts`: `artist,country,id`), countries, Hangul, kana, Chinese readings, sound folding, search, typo fallback, browse (artists, Recent, sorts), filters (country, funnel), paging, prefs, import/export, the search session. No DOM, no `window`, no `localStorage`. | Only `core/` |
| `src/worker/` | The search worker: builds the index and answers queries off the page. | Only `core/` |
| `src/ui/components/` | Pieces several screens draw: song rows and lists, the filter set (funnel, search box, country button), sheet head, country button and list, the Saved menu, empty state, toast, menu keys. | `core/`, `ui/icons`, `ui/flags`, `ui/html`, `ui/pager`, `ui/context` (types), other components |
| `src/ui/tabs/` | One file per tab (`search`, `artists`, `top`, `saved`), each with its own pager, view and taps. `tab.ts` is the shape app.ts expects. | components and the above; never another tab or a sheet |
| `src/ui/sheets/` | One file per sheet (`song`, `settings`, `artist`, `transfer`). | components and the above; never a tab or another sheet |
| `src/ui/` (top level) | `app.ts` (wiring), `context.ts` (the shared `App` object), `shell.ts` (header, nav, dialogs), `fit.ts` (rows per page), `pager.ts`, `search-client.ts`, `subset-search.ts` (the box of Saved and Recent: asks the same engine, keeps the list's own order), `theme.ts`, `icons.ts`, `flags.ts`, `html.ts`, `boot.ts`. | Only `app.ts` imports tabs and sheets |
| `src/styles/` | One CSS file per part of the screen, `NN-part.css`, imported in order by `index.css`. | Tokens from `01-tokens.css` only |

## How the parts talk

- **`App` (`src/ui/context.ts`)** is the one shared object: the song list, `prefs` and `persist()`, `placeOf` /
  `fromPlace` (rows refer to songs by place), `route()`, `rowsPerPage()`, and a few actions that cross parts:
  `render`, `refit`, `toast`, `toggleStar`, `openSong`, `openArtist`, `showArtist`. `app.ts` fills in the actions.
  A tab or sheet calls `app.openSong(song)`; it never imports the song sheet.
- **A tab** (`src/ui/tabs/tab.ts`) gives `view()` (markup for the page area, or `undefined` to keep the screen
  while a search answer is on its way), its `pager`, and optional `click` and `input` handlers. `app.ts` sends a tap
  to the tab first, then to the shared row handling (star, open), then to the tab's pager.
- **Songs and artists are two files.** `songs.csv` points at artists by id (`artist_ids`), so `loadSongs(text, artists)` needs `loadArtists(text)` first, on the page and in the worker (`init` carries both texts). A `Song` has `artists` (objects) and `artist` (their names joined). The Artists tab and the artist modal use artist ids (`ArtistGroup.id`, `app.openArtist(id)`).
- **The search** goes through `SearchClient` (`src/ui/search-client.ts`): query and how many results in, places and
  a match count out, from the worker or the page. `src/core/search-session.ts` asks one question at a time and keeps
  the last answer on screen. Artists asks the same worker (`target: 'artists'`, one entry per artist). The UI never calls the search index directly, except the artist modal, which
  searches one artist's songs on the page.
- **Lists** use `createPager()` and `songList()` (`src/ui/components/song-list.ts`), so every list pages, sorts
  and draws rows the same way. Filters (country, has a number) come from `src/core/filters.ts`.

## Where does my change go?

| Change | Files |
|---|---|
| New search trick (a spelling, a script) | `src/core/` (a new file if it is a new idea), plus its unit test. No UI change. |
| New column in a CSV | `src/core/songs.ts` or `artists.ts` and their tests; ask Homer first (see CLAUDE.md). |
| New artist, or another artist on a song | No code: a row in `data/artists.csv` (next free id), then its id in the song's `artist_ids`. |
| New songs, artists or countries in the CSVs | No code. Follow [`data-principles.md`](data-principles.md) (no duplicates, conflicts go to an issue). |
| New remembered setting | `src/core/prefs.ts` (one line in `Prefs`, `DEFAULT_PREFS` and `loadPrefs`) and its test. |
| New filter | `src/core/filters.ts`, then the tab that shows its button. |
| New control in one tab | That tab's file, its CSS file, and a Playwright test. |
| New sheet | A file in `src/ui/sheets/`, a `<dialog>` line in `shell.ts`, one line in `app.ts`, a CSS file. |
| New tab | A file in `src/ui/tabs/`, a nav link in `shell.ts`, a route in `context.ts`, one line in `app.ts`. |
| Something two screens draw | A component in `src/ui/components/`. |
| Colours or sizes | `src/styles/01-tokens.css` only. |

## Rules (checked in CI)

1. `core/` imports only `core/` and never uses `document`, `window` or `localStorage`. It stays 100% unit tested.
2. `worker/` imports only `core/`.
3. Components never import a tab, a sheet or `app.ts`.
4. Tabs and sheets never import each other. Only `app.ts` imports them.
5. CSS: `index.css` imports every `NN-part.css` in name order (the order is the cascade). A class is styled at the
   top level (the first class of a selector) from one file only, so two parts cannot clash the way `.menu` once did.
   Name new classes after their component (`.country-menu`, not `.menu`). `14-touch-motion.css` is the one file
   allowed to adjust other parts (touch sizes, motion). Five classes that were already shared are listed in
   `tests/unit/styles.test.ts`; that list must not grow.
6. Colours come only from the tokens.

## Keeping merges small

- Lists that every feature adds to (icons in `icons.ts`, fields in `Prefs`, rows in `tests/fixtures/*.csv`): add
  new entries in their own line, not at the very end, where every other branch adds too.
- Unit tests never read `data/*.csv`; checks on the real data files are in `tests/data/data.test.ts` (same `npm test`). Static test data lives in `tests/fixtures/` or inline in the test.
- Browser tests read counts from the fixture (`FIXTURE_SONGS` in `tests/e2e/helpers.ts`), never as a fixed number.
- Shared locators and `seed()` (start with remembered settings) live in `tests/e2e/helpers.ts`.
