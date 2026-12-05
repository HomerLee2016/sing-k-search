# Sing-K UI/UX decisions and lessons learned

The history of *why* the app looks and behaves as it does, so it can be reviewed later without re-reading the PRs and chat threads. The short rules are in [`docs/ui/ui-principles.md`](ui/ui-principles.md); this file adds the reasons, the owner's feedback and what we would do differently.

## Status tags

Every item says where it lives, so this file never claims more than the code does.

- **[main]**: merged. (Paging #6, first load #8, search #10 and #13, Export / Import #15, artist modal #14, country #16 and #17 are all on main.)
- **[refactor PR]**: open, the code split described in [`docs/architecture.md`](architecture.md). No screen changes.

When a PR merges, change its tag to **[main]**.

## 1. Principles

| Decision | Why | Lesson |
|---|---|---|
| **Mobile first** [main]. Designed at 390px, then checked on desktop. | It is used at a karaoke table, one-handed, in a dim room, often on weak signal. | Design the phone first; desktop is a check, not a second design. |
| **Little text, one screen** [main]. The number you need is the biggest thing. No section headings over lists. | The owner's rule. Reading is slow in a bar. | Before adding a label, ask whether the screen already says it. |
| **No external links** [main]. No `target="_blank"`, no raw file links. The issues address in the disclaimer is plain text. | A link can take someone out of the app with no way back. | Keep it plain text and check the "No dead ends" list in `ui-principles.md`. |
| **Nothing leaves the phone** [main]. Saved songs, open counts, recent searches and settings are in `localStorage`. | No account, no server, works offline. | Any new setting goes through `src/core/prefs.ts` and gets a test. |
| **Colours and sizes from tokens** [main]. Only the variables in `src/styles/01-tokens.css`. | One place to change; both themes stay in step. | No raw colours in rules or markup. |

## 2. Song number display [main]

- **Big keypad digits.** The song sheet shows the number as one key per digit, like the remote's number pad, and the row shows it in the largest row text on the right.
  - **Why:** the job is to punch the number into the remote. Seeing it as keys makes that fast and readable across a dark room.
  - **Lesson:** the hero number is the only thing allowed to ignore the type scale. Text-size scaling leaves the keys alone.
- **One machine at a time.** The TJ / KY switch in the header decides which number every row shows, so rows carry no labels. The sheet shows the other machine's number in one line. The choice is remembered.
- **Missing numbers stay empty** ("No KY number"). We never guess a number.

## 3. Search tab [main]

- The search box sits under the header and stays on screen. Search is live; the keyboard's Search key only hides the keyboard, and touching the list hides it too, so more rows fit.
- Query types supported today: English title, Korean title or alias, half-typed Hangul (`기ㅊ`), first consonants (초성, `ㄱㅊ`), romanized Korean (`gicha`), a song number, and several words in any order across title, artist and aliases. Substring matching works (`utterf` finds Butterfly).
- Recent searches show as chips only when the box is empty and has not been typed in since the app opened. Clearing the box (X or backspace) leaves nothing behind, no chips, no message (owner: "I type ikura, press X, and ikura shows below the search bar"). The chips come back on the next start. Every tab and the artist modal has a test for the clear flow (`tests/e2e/clear.spec.ts`).
- **Sound-based search [main]:** a sound-alike spelling finds the same song (Bingsu = Bingsoo, Gangnam = Kangnam; Hangul is also read as it sounds, 신라 = silla). First letters in Latin work (`bn` for 봄날, `blg` for Boys Like Girls). Artists with a common surname are found by any usual spelling (Lee / Yi / Rhee, Park / Bak, Kim / Gim). Real text matches rank above sound-alike ones, so a looser match never beats an exact one. No screen changed: same search box, same list.
  - **Why folded keys, not a variants list:** one key per field keeps the index small. Letters that people swap (g/k, b/p, d/t, r/l, u/o, c/j, h dropped, a doubled letter counts once) share one letter. Half a word still matches the start of the whole word, which keeps narrowing as you type correct.
  - **Honest cost:** building the search keys takes roughly 3x longer (measured 143 ms to 550 ms for 60,000 songs on a fast machine, so a few seconds on a slow phone, built in the background). The proper fix is to build the keys when the site is built. Not done yet.
- **More ways to type [main]:** no screen changed. Kana by romaji (`sakura` finds さくら and サクラ; both Hepburn `shi, tsu` and Kunrei `si, tu` spellings, and either kana script finds the other). Chinese characters by Mandarin pinyin (`chenyixun`, first letters `cyx`), Cantonese (Jyutping and a Yale-like spelling, so `chanyikseon` and `cys`), the Korean reading (진혁신, and 초성 of it), and the Simplified or Traditional form (爱 finds 愛 and the reverse). A short list of Japanese surnames finds 高梨 and 小鳥遊 by `takanashi` or by each other. When a search finds nothing, a word that is one slip from a word in the song list is tried (`saranng`, 사량해요), with no message on screen.
  - **Why build-time readings:** the per-character table is cut when the site is built to the 2,700 characters the songs use (76 KB, about 25 KB compressed, loaded with the search worker). The full table (18,000 characters, 324 KB) stays in the repo as `data/hanzi-readings.tsv` and is never downloaded by users.
  - **Why no kanji readings:** kanji readings depend on the name, not the character, so only the short surname list is used; add a line in `src/core/names.ts` for more.
  - **Honest limits:** a character with several readings uses the first one; a name can be read wrong. The `aliases` column fixes one song. The first typo fix after opening the app builds a word list, about 0.4 s here and likely a few seconds on a slow phone, in the worker, and only when a search finds nothing.
  - **Two-stage search keys:** stage one (text, Hangul letters, 초성, Simplified / Traditional, the other kana script) is ready first; stage two (everything typed in English letters: romanization, first letters, pinyin, romaji) builds right after, in the background. A search with no English letters (Hangul, 초성, a number) answers after stage one only, so on a slow phone Hangul works after roughly a second. A search with English letters waits for stage two (the small spinner in the search box covers it). Measured on 59,568 songs on a fast machine: stage one about 240 ms, stage two about 400 ms, both about 600 ms (737 ms before this change).
  - **Not done, and why:** prebuilding the keys when the site is built. The prebuilt keys measured 1.1 to 1.5 MB compressed, as big as the song list, to save a few seconds of background work. **Idea parked:** answer English-letter searches from the plain text at once, then refresh when stage two is ready; try the app on a real phone first.
- **Lesson:** the UI only talks to a `SearchClient` (query and how many results in, song places and a match count out) [main, #8]. Paging, sorting and the UI never need to change when the search algorithm is improved. Keep it that way.

## 4. Paging [main]

- **Page size follows the window height.** Rows per page = what fits between the header and the pager, kept between 5 and 20, fallback 10. Measured values: 9 rows on a 390x844 phone and a 1280x800 desktop, 6 on a 360x640 phone.
  - **Why:** the owner's "one screen, no scrolling" rule, on every screen size. A fixed 10 would scroll on small phones and waste space on tall ones.
- **Keeps position on resize.** The first row you were looking at stays on the page after a resize or rotation (row 21 on page 3 of 10 becomes page 5 when pages shrink to 5 rows).
- **No re-measure when the keyboard opens.** The phone keyboard shrinks the window, which would change the page size under the user's fingers. Rotation (a width change) does re-measure.
  - **Measured, not assumed:** the row, sort row, pager and header heights are read from the screen on open, on every resize and after a Text size change (they grow with Large text), then it measures once more because the redraw can change them.
  - **Owner feedback:** "after changing font size, you should recalculate the songs per page". The first version used fixed heights, so Large text left too many rows. Fixed by measuring, with a test that Large text gives fewer rows and the pager stays above the nav.
- **With the search worker.** The best-match order asks the worker only for the songs up to the page reached; the next page asks for more while the list stays as it is. A sort or the filter needs every match, so it asks for all of them and sorts on the page (remembered, so a redraw does not sort again). Sorting 60,000 songs by title the first time is the slowest case.
- **Prev / next, not "Show more".** The page stays the same size however far you go and shows where you are ("2 / 12"). The old "Show more" kept growing the DOM. Cost per render is now fixed.
- **Where you land.** A new query, tab, sort, filter or machine goes to page 1. A star tap keeps the page. A shrinking list lands on the last page.
- **Accessible.** Labelled region, "Page 2 of 12", disabled ends, focus stays on the control just used.
- **One screen.** The pager sticks just above the bottom nav.
  - **Owner feedback:** on a short desktop window the pager slid under the bottom nav ("Overflow here"). Fixed by making it sticky and adding a short-window test.

## 5. Sort, filter and their alignment [main]

- **Sort** applies to every list (Search, Saved, Recent, Artists): the list's own order (best match / saved order / most opened), Title, Artist, or No. (the selected machine's number, songs without one last). Recent keeps each song's real rank when sorted. Each tab remembers its sort.
- **Sort icon.** The owner asked for an icon so people know the row is for sorting.
- **Funnel icon [PR #26]** left of the search box: **a picture only, like the sort icon; it does nothing when tapped** (owner: "the filter icon is just display, similar to the sort icon"; it used to toggle "only songs with a number on this machine", which switched the list unexpectedly). Every list now shows all songs, with a dash where the machine has no number. The icon is a `<span>`, in the same column and width as the sort icon, on every tab and in the artist modal. The old toggle (`onlyNumbered`) is gone from the UI; the core filter keeps the option, unused. Lines below about the toggle describe the earlier behaviour.
  - **Decision to revisit:** the first filter is ours, picked because the owner did not name one. Other filters (Korean only, etc.) are not built.
- **Alignment lessons (owner feedback):**
  1. "Those icons should align": the funnel button was wider than the sort icon. Both now share one column and one width, so the search box and the sort switch start at the same edge.
  2. "No need for a frame, align with sort": the funnel is frameless like the sort icon. When active it turns the accent colour with a soft background.
  - **Lesson:** controls that belong together share a column, a width and a style. Add a test that measures alignment; the eye notices a few pixels.

- **Even gaps [PR toast-top-layer]:** owner: "the gap between filter and sort is larger than between sort and list". It was 14px against 8px (header bottom padding 10 + content padding 2 + sort row margin 2). Now 8px both ways on every tab and in the artist modal (header bottom padding 6, no sort row top margin; the modal adds 8px). A test measures both gaps on Search, Artists and the modal.

## 6. Artists tab [main]

- Its own search box on top (Hangul, half-typed, 초성 or romanized), with the sort row below it: **A-Z** or **Songs** (song count).
- **Same structure as Search.** Search row, then sort row, with the sort icon's column left of the box (empty here, since artists have no funnel filter). Box and sort switch start at the same edge as on Search. Owner feedback: "sort and filter in 1 line, align with the Search tab". Covered by an alignment test.
- **Why:** owner request: "search the artist at the top, then sort by name / code number". Artists have no code number, so song count is the numeric sort.
- **A tap on an artist opens a modal** with only that artist's songs. The Artists tab does not switch away. Owner request: type to filter artists, pick one, then pick several songs until closing.
  - The modal copies Search: a funnel (only songs with a number), a filter box, the sort row (A-Z / Title / Artist / No.), as many rows per page as the modal height holds (it fills the screen, leaving a gap on top about one song row high (56px)) and the pager. Fixed height, so it does not jump while filtering.
  - Star saves a song and the modal stays open, so many songs can be picked in one go. A tap on the row opens the number sheet on top; closing it returns to the modal.
  - **"Same artist" [owner request]:** on the song sheet it now goes to the Artists tab and opens that artist's modal, the same modal and slide as a tap in the list. It works from Search, Saved, Recent and from inside the artist modal (the modal is refilled, never stacked). The song sheet closes, the Artists tab is active, and closing the modal leaves you on the Artists tab (the simplest consistent rule). The artist is the song's artist, matched with the same key the Artists tab groups by, so it opens the right entry. A song has one artist name, so there is no credit list to choose from. It used to search for the artist on Search.
  - **Toast above the modal [PR toast-top-layer]:** owner report: "after closing the songs from artist, shows a purple bar". Most likely the dark purple "Saved" message: a star tapped inside the modal showed its message behind the modal (the modal is in the top layer), so it appeared when the modal closed. The toast is now a popover (`popover="manual"`) and shows above the modal at once. It cannot be tapped (the modal makes the rest of the page inert), which is fine for a 1.8 s message. Not reproduced on a real phone from here; found by reading the code, so it needs the owner's confirmation.
  - **Dropped:** the slide-back animation from PR #11's follow-up idea; the owner no longer wants it because there is no tab switch.
  - **Opens and closes with a slide [PR flags-modal]:** owner request. The modal slides up from the bottom (0.28 s) and slides back down when closed by the X, Escape or a tap on the backdrop (0.22 s); the dialog is removed only after the slide ends (`closeSheet` in `components/sheet.ts`, with a 400 ms safety timer). Every sheet shares the rule (CSS in `14-touch-motion.css`), so Settings, Export/Import and the number sheet do the same. Wide screens, where a sheet is a centred card, fade and lift 24px instead of crossing the screen. With reduced motion there is no animation and it closes at once. Only transforms and opacity move, so the page never widens; a second tap during the slide-down is ignored. The e2e suite runs with reduced motion on (`playwright.config.ts`) and the two animation tests turn it back on.

## 7. Settings [main]

- **Appearance** [main]: Light / Dark / Device (default) as icon + text radio cards. Saved in `localStorage`; `public/theme.js` applies it before first paint so the page never flashes the wrong theme.
- **Text size** [main]: Small / Medium / Large as icon + text radio cards, the same style as Appearance (owner's request). Default Medium.
  - Scales every text size together (Small x0.9, Large x1.2) through one `--scale` variable. The keypad digits keep their size. Applied before first paint. Changing it re-fits the rows per page.
  - **Lesson:** a test checks that Large text does not overflow the width and the bottom nav stays visible. Large text is where layouts break first.
- **Sheets open from the bottom** [main]. Settings and the song sheet are bottom sheets on phones and centred cards on desktop (`ui-principles.md`, Controls), so one thumb reaches the close button and the choices.
  - **Owner feedback:** "Settings is the gear at the top, so why does the sheet come from the bottom?" Kept as is: both sheets share one behaviour, and the bottom is where a thumb is. It is listed under open questions if the owner wants the Settings sheet to drop from the top instead.
  - **Owner feedback:** "why is this modal so transparent?" It was not: the screenshot was taken during the 0.25 s fade-in. Screenshots must wait for the animation (about 0.8 s) before capture. Checked at 360x640 with Large text, light and dark: the settings sheet is fully opaque.
- **Disclaimer** [main]: the last thing in Settings, and the first thing in the README under the title. Short, plain text, no links. It says the app is unofficial, numbers come from community sources (Namu Wiki, CC BY-NC-SA 2.0 KR) and may be wrong, and how to ask for a correction.
  - **Song list date [PR claude/project-thread-9d9pwb]:** the first line of the About text (so it stays on screen without scrolling, even at Large text on a small phone) reads "Song list updated YYYY-MM-DD" (owner request: show the DB refresh date). It is the commit day of the last change to `data/songs.csv`, `artists.csv` or `aliases.csv`, read from git at build time (`scripts/data-date.ts`, injected as `__DATA_UPDATED__`). **Gotcha:** the deploy workflow checks out one commit (no history), so on the live site it is the day of the last deploy, not of the last data edit, unless the checkout fetches full history (`fetch-depth: 0`, a deploy setting not changed here). With no git at all it falls back to the build day; never a typed-in date.
  - **Disclaimer page [owner request, 5 Dec]:** the Settings page keeps only Appearance, Text size, "Song list updated yyyy-mm-dd" and a **Disclaimer** row. Tapping it slides a second page in from the right inside the same sheet (`<` Back at the top-left, "Settings" title, X at the top-right); Back slides it out to the left. The text is the old About text, including the data credit: "Namu Wiki (CC BY-NC-SA 2.0 KR) and karaoke-codes by benjiminii (MIT)" (text only, no link; the link and the MIT notice are in the README and `data/karaoke-codes.LICENSE.txt`). The page scrolls on its own while the head stays. **How the slide works:** both pages sit in one grid cell and move with `transform`; the box animates its height from the old page's height to the new page's (set in `settings.ts` while sliding, cleared after), so a taller disclaimer does not jump. The hidden page is `inert`, so it cannot be tabbed to. With reduced motion there is no slide. **Lesson:** do not animate `height: auto`; measure both heights and set one explicitly for the move.
  - **Close at the top-right [owner request, 5 Dec]:** every sheet (Settings, song, artist modal, Export/Import) now has the X at the top-right (`sheetHead` in `components/sheet.ts`: left slot, title, Close). The left slot is empty except Back on the Settings disclaimer page.
  - **Bot friction** [main]: the About text also asks people not to scrape or bulk-copy the song list and points to the Namu Wiki licence terms. `public/robots.txt` asks crawlers not to fetch `assets/` (where the hashed song files live) and names common AI scrapers. The app page stays indexable. This only deters well-behaved bots: a site on GitHub Pages cannot block anyone, and a project page's robots.txt is only read by crawlers if the site is at a domain root. The song files already get hashed names from the build.
  - **Why there:** it is needed but not needed on every visit. The README is where a reader or rights holder looks first; Settings is where an app user expects "about" text. It never sits on the search screen.

## 7b. Saved: Export and Import [main]

- **Kebab menu on the Saved tab.** A three-dot button at the end of the sort row opens a small dropdown with **Export** and **Import** (owner's spec). On an empty Saved tab the button sits alone at the right, because Import must work with nothing saved. It is a real menu: `aria-haspopup`, `aria-expanded`, arrow keys, Home / End, Escape and a tap elsewhere close it, focus goes to the first item on open and back to the button on close.
  - **Why a menu, not two buttons:** the one-screen rule. Two rare actions should not cost a row. The sort row took the button by giving its buttons less side padding and tucking the kebab 4px closer; it still fits 360px at Large text (a test measures it).
- **One sheet for both jobs** (`#transfer-sheet`), same bottom-sheet / centred-card behaviour as Settings: X, Escape or backdrop close, focus returns to the kebab, a tab change closes it.
  - Two segmented controls (fixed choices, so no dropdowns): **TJ / KY** (starts on the machine in the header) and **File / Numbers** for Export, **File / Paste** for Import.
  - **Export, File:** Save file downloads `sing-k-saved-tj.json`. **Export, Numbers:** a read-only box with one number per line and **Copy numbers**. If the clipboard is blocked the text is selected and the sheet says to copy by hand.
  - **Songs with no number on the chosen machine are left out**, and the note says how many ("3 songs. 1 left out: no KY number."). We never invent a number.
  - **Import, Paste:** numbers split by spaces, new lines, commas or semicolons. **Import, File:** choose a file the export made.
  - **Result:** three counts, **Added / Already saved / Not found**, plus the unknown numbers (first 6, then "and N more") and how many entries were not numbers. It shows in the sheet, so the person sees it before closing; the Saved list behind has already updated.
- **File format** (version 1): `{ "app": "sing-k", "version": 1, "machine": "tj", "songs": [ { "number": "38767", "title": "Flower", "artist": "아이유 (IU)" } ] }`. Title and artist are for people reading the file; import ignores them. A later change to the format raises `version`, and an older app refuses a newer file with a plain message instead of guessing.
- **Import matches by number on one machine** against the song list. A file names its machine, so a KY file is matched as KY even if TJ is picked (the picker then switches). Import only adds: new songs go to the front in file order, nothing already saved is removed or reordered, and saved songs the list no longer has are kept. No confirmation is needed because nothing can be lost.
- **Files are untrusted.** Over about 2 MB or 20,000 entries is refused before it is parsed; bad JSON, a different app, a newer version, or no machine each give one short message; entries that are not 1 to 7 digits are counted, never used. Only numbers from a file are used, and every piece of text drawn is escaped, so a file cannot add markup. Tests cover this.
- **Offline, no links.** The download is a Blob made on the phone; nothing is fetched and there is no visible file link. The saved list in `localStorage` keeps its key (`sing-k:v1`). Export and import use song numbers, not ids, so they are unaffected by how ids are made, and a file from before number ids still imports.
- **Lesson:** a result that can be missed (a toast) is wrong for an import, because a dialog covers toasts. The status lives inside the sheet.

## 8. Loading and error screens [main]

- The song list is its own file, fetched at startup and saved for offline use. While it loads, a centred spinner shows (it is in `index.html`, so it appears before any JS runs).
- If the list cannot load: "Can't load songs" and a **Try again** button. No technical text.
- **Why:** with 60,000 songs the file is 2.35 MB; a blank screen would look broken. The spinner respects reduced motion (slower spin).
- **Lesson:** every wait needs a visible state, and every failure needs a way forward without reloading by hand.

## 9. Performance rules

The owner calls "the app must not feel laggy" a **MUST**.

- **[main]** First list on screen about 2.8x faster on a 60k list (Pixel 7 emulation, 4x CPU: 3.6 s to 1.3 s). App JS is 22 KB instead of 2.4 MB. Search ranks only the rows shown, typing narrows earlier matches, and a pause of 120 ms is used only once a search takes over 40 ms.
  - **Honest limit:** typing at once right after load is slower than before until the search keys finish building. A list of 8 MB (about 200k songs) is **not solved**; the real fix is a Web Worker or splitting the data.
  - **Lesson from the PR:** earlier keystroke numbers were wrong because they did not wait for the results. Measure the time until the list shows the new results.
- **[main]** Agreed rules:
  - Search runs off the main thread (a Web Worker) so typing never freezes.
  - If results are slow, show a **rotating refresh icon at the right end inside the search bar**, not over the song list, so the previous results stay visible. Stale answers are dropped, so the list always matches the last thing typed.
  - A prebuilt n-gram index (about 2.3 MB extra download) is skipped for now; the delay of plain searching is acceptable to the owner.
- **Known cost [main]:** the artist modal searches one artist's songs on the page, so the page bundle includes the search code again (page JS 63.8 KB, 24.8 KB compressed; the build warns about it). Loading it only when the modal opens would win that back; not done in the refactor PR because it changes timing.
- **Rule for all future UI work:** a slow operation must never blank or block the screen. Keep the old content, show a small indicator, then swap.


## 10. Country button and flags [main]

- **One list, a country per song.** The country is data, never a guess in the app. `data/artists.csv` (`artist,country,id`) sets it for every artist, and a song takes the countries of its artists; the optional `country` column in `songs.csv` overrides it for one song. Empty = unknown.
  - **Why not one file per country:** the search Worker already holds the whole list, so filtering is as fast as loading a smaller file; split files make hand edits, the duplicate check and offline caching harder. Owner agreed (the thread's proposal).
  - **Why an artist list:** about 19k artists against 60k songs, and fixing one artist is one line. The first draft of it was filled from my own knowledge of the biggest Latin and Han names plus script rules (kana = JP, Hangul = KR); roughly 4,000 small artists are still unknown. The owner reviews and edits it.
- **Button:** a flag only, at the right of the search box on every tab (same row, same 40px column). Tap opens a list of `flag + name`: All countries (globe, no filter, the default), Korea, Japan, Mainland China, Hong Kong, Taiwan, Other. Owner decision: the globe means no filter. Remembered in `sing-k:v1`.
  - **Other** holds every code without its own entry (Philippines, Indonesia, US, UK...) and has its own grey tag, so it is never mistaken for the globe.
  - **Songs with no known country** show only under All countries.
  - **Saved and Recent** have the button too and follow the same choice (PR recent-align); before, they were unfiltered because they had no button. Flags show whenever the list mixes countries (All countries).
- **Flags are small SVGs drawn in the app** (`src/ui/flags.ts`), not emoji: Windows Chrome and some iPhones do not draw flag emoji. Owner asked for Hong Kong and Taiwan as their own flags and suggested a Samoa fallback for phones that cannot draw the Taiwan emoji; drawn flags make a fallback unnecessary, and Samoa's flag would be wrong for Taiwanese songs.
- **Rows [PR flags-modal]:** a 17px flag before the artist on every row of every list (Search, Saved, Recent, the artist modal) and before every name in the Artists tab, Korea included, also when one country is chosen (owner: "even with a country filter, still show the flag so the format aligns"). Owner request: "all artists have a flag, aligned, same format". Before, Korea (the default country) was left out, so Korean rows looked different from Japanese ones. An artist with no known country gets an empty slot of the same size, not a made-up flag, so names still line up. One component draws it (`src/ui/components/row-flag.ts`). Artists get their country from their first song that has one (`ArtistGroup.country`).
  - **Several artists on a song [owner request]:** since the artist-id migration (5 Dec) a song lists its artists by id and the code no longer splits names. Members from different countries: the best ranked is the song's main country (the row's flag), KR > JP > HK > TW > CN > global (`COUNTRY_RANK`, owner's ranking); among global countries the first artist listed.
  - **One song, several countries [owner request, 5 Dec]:** a credit such as 林俊杰.蔡卓妍 (TW + HK) shows under every country of its artists, so the HK and the TW filter both find it (`artistCountries`, `Song.otherCountries`). The flag on the row is the best ranked country. `林俊杰.蔡卓妍` is now two artists (林俊杰 TW, 蔡卓妍 HK) in the song's `artist_ids`; the row shows `林俊杰, 蔡卓妍`.
  - **Filling blanks:** about 870 artists added to `data/artists.csv` from my own knowledge, plus script rules (Thai = TH, Cyrillic = RU, Hangul = KR, kana = JP): Filipino, Thai, Latin, US/UK, J-pop and enka, K-pop groups, well-known Chinese singers. Blank songs went from 5,363 to 3,220 of 59,566; the rest is a long tail of 1-3 song artists, mostly Latin-letter names, that needs real lookup. Unverified: the owner reviews the file.
- **List:** a floating menu under the button, closes on a pick, a tap outside or Escape; arrow keys and Enter work. It is a menu because the owner asked for a dropdown; the earlier rule "no dropdowns for fixed choices" is for two or three choices.
- **Cost:** with a country chosen the search asks the Worker for every match, as the "has a number" filter already does, and filters on the page. A list per country for Artists is made the first time it is needed.
- **Not done:** the dropdown does not open by itself on first launch (the proposal said it would). It would sit over every first screen and every existing test; the default is All countries, so nothing is hidden. Say if you want it.
- **Lesson:** `#` starts a comment in the CSV files, so an artist whose name starts with `#` cannot be listed (three were left unknown).

## 10b. Recent tab and the filter set [PR recent-align]

- **One search engine for every box [PR recent-align]:** owner asked whether Artists really used the Search module. It did not: it had its own simpler matcher (no sound-alike spellings, no typo fallback). Now the Artists box asks the same Worker engine, over one entry per artist (`artistEntries`), so initials, sound-alike spellings, readings, typos and aliases all work the same. Saved and Recent were believed to use it too, but they did not (see the next bullet). A late answer to an older question is dropped.

- **Saved and Recent boxes are as smart as Search [PR fix/saved-recent-smart-search]:** owner: "saved and recent tab, the search is smart as the one from Search tab, can filter both song name and artist". The note above was wrong: `narrowSongs` built its own small index of the saved songs on the page, with no Chinese/kana readings and **no artist aliases**, so `Bangtan Boys` or `방탄소년단` found nothing in Saved or Recent although Search finds BTS. Now both boxes ask the same Worker engine as Search (`src/ui/subset-search.ts`, whole song list, no limit) and keep the saved or recent songs it found, **in the list's own order** (saved order / last opened), not best-match order. So the result is what Search returns, restricted to the list; the typo fallback also works from the whole list's words. The last answer stays on screen until the next one arrives, a late answer is dropped, and clearing the box redraws at once. `narrowSongs` is gone (text matching no longer lives in `core/filters.ts`). **Lesson:** a doc line saying "uses the shared engine" was not checked against the code; the test now runs one set of queries (title, artist, 초성, romaji, kana, aliases, typo) on both tabs (`tests/e2e/saved.spec.ts`).
- **Top is now Recent** (clock icon). Owner: "Top tab - change icon and text to Recent". Owner: "Recent default rank by the latest view". The default order is **last opened first** (`recentSongs` in `core/browse.ts`); the rank numbers are gone, since the order is time, not rank. The sort switch stays: Recent / Title / Artist / No.
  - **Stored data:** a new `viewed` list (song ids, newest first, at most 200) in `localStorage`; the old open counts are still kept. Older saved data has no `viewed`, so those songs follow the newly opened ones, most opened first, then A-Z, and move up as they are opened again. Nothing is lost or migrated.
  - Shows the last 20 opened songs.
- **Filter set on every tab** (owner: "filter icon left of the search input on all tabs, and a search input for Recent; make the filter icon, search input and country picker a set, so we can add it easily as a module"). One component, `src/ui/components/filter-set.ts`, draws the funnel, the search box (with clear button) and the country button; each tab gives its own `FilterSet` entry (route, id, label, placeholder). The header holds one row per tab and shows the open tab's. New tab: add an entry, call `mountQueryBox`.
  - The funnel and the country button are one setting for the whole app (`app.state.onlyNumbered`, `prefs.country`); the search box is per tab and remembers its text.
  - Search: all songs. Artists: artist names; an artist sits under their own country only (a song with two artists shows under both countries in Search, but each artist is listed once, under theirs); the count is the artist's songs that pass the funnel. Recent: songs opened here. Saved: saved songs, so one can be found and un-starred. Recent and Saved keep their own order while filtered (`narrowSongs` in `core/filters.ts`).
  - The artist modal keeps its own funnel and has no country button.
- **Alignment audit** (measured with `getBoundingClientRect` at 390x844, 360x640 and desktop, three text sizes; test: `tests/e2e/align.spec.ts`):

| Was off | Now |
| --- | --- |
| Artists drew its search row in the scrolling page: 10px lower than Search, scrolled away, 2px gap to the sort row (Search: 14px). | Every tab's row is in the sticky header, so box, country button, sort row and list start in the same places. |
| Artists used its own spacer for the funnel column. | The funnel is on every tab; one rule. |
| Saved: the menu button stuck out 6px past the content edge (negative margin) and the sort row squeezed the four sort words. | The menu sits inside the edge, under the gear's right edge. On that row only, the sort icon column is 28px and button padding 0, so the four words fit at 360px with Large text (CI fonts are wider than a dev machine's). |
| Sheets (settings, song, Export/Import) used a 20px side gutter, the artist modal and the page 16px. | One 16px gutter. |

- **Left as is:** the artist modal's search box is wider than Search's because it has no country button.
- **Lesson:** a control that is the same on two tabs should be drawn in one place, not once per tab.

## 10c. App icon [main]

- **One logo everywhere.** Purple tile, white mic tilted about 32°, purple K on the head, cone handle, S-shaped wire. Only purple and white. The owner picked it from three ideas and tuned the length and the wire.
- `public/icon.svg` is the source. The favicon, manifest, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` and the header logo all come from it; the PNGs use a square tile.
- The header shows `icon.svg` as an image, so changing the logo means changing one file.

## 11. Code layout [refactor PR]

- **One file per tab, sheet and shared piece; one CSS file per part.** `src/ui/app.ts` had grown to 758 lines in one function, and every feature PR (artist modal, country button) edited it in many places, so parallel work kept conflicting. The country PR's `.menu` class clashed with the Saved menu's (#17). The split and its rules are in [`docs/architecture.md`](architecture.md). No screen changed.
- **Lesson:** a shared component (song list, search row, sheet head) is cheaper than a third copy. Name CSS classes after their component; a unit test now fails on a class styled from two files.

## 12. Review checklist for any UI change

Run through this before opening the PR, and put the screenshots in the thread (never commit them).

1. **Alignment:** do related controls share a column, a width and a style? Check icons and rows next to each other at 390px.
2. **Overflow:** no sideways scroll, nothing hidden under the bottom nav. Check a **short desktop window** (about 1280x800 or less) and a **small phone** (360x640).
3. **Light and dark:** screenshot both. Text keeps 4.5:1 contrast.
4. **Large text:** set Text size to Large and check the same screens.
5. **One screen:** can the main job be done without scrolling? If a new row was added, check the small phone again.
6. **Accessibility:** touch targets at least 40px (44px on touch screens), labels on icon-only buttons, focus kept after an action, `aria-live` for toasts, reduced motion respected.
7. **Waiting and errors:** is there a visible state for slow and failed? Is the previous content kept while loading?
8. **No dead ends:** you can reach Search from every screen and sheet; no external links.
9. **Reusable:** does it use the shared pager, components (`src/ui/components/`), tokens and prefs instead of a copy?
10. **Screenshots:** wait for animations and transitions to finish before capturing (sheets fade in), or the shot shows a half-transparent screen that is not a bug.
11. **Tests:** a Playwright test for every new screen, sheet or way to do a job, on phone and desktop.

## 13. Open questions

- More filters than "has a number on this machine"?
- Whether the sort row should move into a menu if a smaller phone starts to scroll (first raised in PR #6; the owner has not asked for it).
- Should Settings open from the top, near the gear, instead of as a bottom sheet? (First raised in PR #6. Today both sheets are bottom sheets, a rule in `ui-principles.md`.)
- Should Western pop (US, GB) get its own entry in the country list, instead of sitting under Other?
- Real-phone speed test after the search work, to decide on the Web Worker, split data or an index.

## 13. Artist aliases [PR aliases]

- **No new screen.** Same search boxes (Search, Artists). Typing B2ST, BEAST or 비스트 gives the same list; typing a group also lists its members' songs after the group's own.
- **Data:** `data/aliases.csv` (`names,related`), about 6 KB (3.7 KB gzipped) for ~135 artists; a few thousand artists would be ~100 KB (~50 KB gzipped). Fetched beside songs.csv, cached offline. A missing or broken file means no aliases, not a broken app.
- **How:** the query is expanded, not the index: no extra search keys or memory. Only a query that equals an alias (whole query, or one word of it) costs extra scans (one per other name, members artist-only). Other searches are unchanged. Measured on 60k songs: alias searches 25-75 ms (in the worker), others 1-3 ms.
- **Limits:** exact alias only (typing `bea` finds BEAST's own songs but not 비스트's); members are matched by artist text, so a common name can pull other artists.
- **One display name per artist (data tidy, owner request):** `songs.csv` used to list the same artist several ways (`쥬얼리`, `쥬얼리(Jewelry)`, `JULIO IGLESIAS` / `Julio Iglesias`, `이문세(Feat.박인수)`). Now `(Feat. …)`, `(Duet With …)` and `(With …)` are dropped from the artist and moved to the song's aliases column (still searchable), spellings that differ only by case, spaces or punctuation use the most common one, and `한글(English)` uses the Hangul name when that artist exists alone. A member shown with a group (`이기광(비스트)`) is left as it is. About 5,900 rows changed and the artist count went from 19,077 to 15,003. Where the new name would repeat a song, the old artist was kept. **Lesson:** a saved song was stored by title + artist, so a saved song whose artist changed was no longer found in Saved. Fixed by number ids (below).
- **Duplicate artists merged (data tidy, owner request, 30 Nov):** the same artist under several names (`BIGBANG` / `Big Bang` / `빅뱅`, reordered duos, Traditional / Simplified, `The X`, `AKMU(악뮤)`, remaining `(Feat. X)` credits) is now one name on the Artists tab, main name = more songs (tie: smaller TJ number). Other names are found through `aliases.csv` or the song's aliases column. No screen changed. Rules and what was left for the owner: `docs/data-principles.md` section 3. **Lesson:** two different artists can share the same letters (`ELO` the rapper and `E.L.O` the band), so a merge needs a check of the songs, not only of the spelling. **Owner decision (same day):** the same title + artist on two rows is allowed; both rows show with their own codes and save, open and count by their own id (Search, artist modal, Saved and Recent were checked).

## Song ids are numbers (owner request)

- **Id format:** `TJ007000`, or `KY012345` when the song has no TJ number: machine letters plus the number padded to six digits (a longer number is kept whole). Title and artist can be tidied without losing a save. Saved songs and open counts (the Top / Recent ranking) are stored by this id in `sing-k:v1`.
- **Either machine's number finds the song.** If a song saved as `KY004321` later gets a TJ number, the id becomes `TJ…`; on load, `KY004321` still finds it and is rewritten to the new id.
- **One-time move on load** (`src/core/song-ids.ts`): ids from before (title + artist) are matched to the song by title, then by the artist as it was written before the tidy (same name ignoring case and punctuation, one name inside the other, or the same alias group). A title only one song has matches even if the artist is not recognised; two possible songs match none. Checked against the song list from before the tidy: 59,485 of 59,566 old ids move to the right song, 80 match nothing and 1 lands on a different version of the song.
- **Nothing is lost:** an id that matches no song is kept as it is (hidden, not counted) and tried again on the next load; two ids of one song become one saved song and their open counts add up. The storage is only rewritten when something changed.
- **Import / export are unchanged:** the file lists numbers, import matches numbers, so old files still import.
- **Not done:** recent searches are text, not songs, so they need no ids. If the Recent tab later lists songs, store their ids the same way.

## Blank artist countries (latest fill)

- After the fill, about 1,118 of 59,566 songs (811 artists) still have no country. These are mostly Han-script singers whose number range mixes TW/HK/CN, plus Vietnamese/Indonesian names and "Various Artists".
- Some rows in `data/artists.csv` are inferred from the TJ number range (KR in most ranges, JP in 6/52/68, PH in 66/67, `ZZ` = other/global for 7/79/90/94). They sit under a comment header so Homer can review them; a few percent may be wrong.

## Artist ids and several artists per song (5 Dec, owner request)

- **What changed for the user:** a song with two artists (`林俊杰, 蔡卓妍`) is under both artists in the Artists tab and the artist modal, and under both countries in the country filter. The song sheet has one button per artist (their name) instead of "Same artist"; a song with one artist still shows "Same artist". Rows show the names joined by `, `.
- **Why ids:** the same credit text could not say who the members are or give each its own country. Ids never change, so renames, merges and country fixes touch one row. Saved and Recent still use song ids.
- **Search:** unchanged. Rows are searched by their joined names, so `林俊杰` finds the duet, and an alias line still works on names.
- **Left as is:** the Artists tab no longer lists an artist under a country only because one song of theirs has that country (a Korean artist's one Japanese-language song). It lists them under their own country.
- **Screenshots for this PR:** `/mnt/project-files/artist-ids/` (phone light and dark, small phone with large text, desktop).

## Saved hidden by the country button (5 Dec)

- **Owner report:** the Saved badge said 18 but the list showed no songs; it came back after changing things in Search. Cause (reproduced): the country button is shared by every tab, so with one country chosen, Saved showed "No match" for songs from other countries while the badge counted all of them. It looked like the saves were lost.
- **Rule:** when the country button alone hides every saved song (no search text), the Saved tab says "Hidden by country: N saved songs are hidden by the country button" and a **Show all countries** link sets the button to All. The badge still counts all saved songs.
- Screenshots for this PR: `/mnt/project-files/saved-hidden/`.
