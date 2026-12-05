# Data principles

Rules for `data/songs.csv`, `data/artists.csv` and `data/aliases.csv`, so any thread or person edits the song list the
same way. Since 5 Dec, songs point at artists **by id**: `songs.csv` has `artist_ids` (`A000012;A000013`) and `artists.csv` is `artist,country,id` (section 3, "Artist ids"). The file formats are in `README.md`; this page is the *why* and the *how*. Based on PRs 20, 22, 23 and 26,
issue 27 and `docs/ky-outstanding.md`.

**Golden rules:** never invent a number; never guess when unsure (list it for Homer); do not add a second row for a song
that is already there (the check is the same code, not the same title: two rows with one title + artist and different codes are
allowed and kept).

## 1. Sources and ownership

- Song numbers come from Namu Wiki pages (CC BY-NC-SA 2.0 KR) that Homer saves as HTML and uploads. Cloud tools are
  blocked by the site's bot check, so do not try to fetch them from the cloud (tried 2026-12-03: plain HTTP gets 403 and
  headless Chromium stalls on the check; the check is not bypassed). `scripts/download_pages.py` (Python) reads a URL list
  (`scripts/urls/namu-tj.txt`, `namu-ky.txt` for KY, or `namu-artist-pages.txt` for the per-artist pages; same script) and saves each page to `namu-html/` (git-ignored, never commit). Run it (`python scripts/download_pages.py scripts/urls/namu-tj.txt --mode browser --headed`, after `pip install playwright` and `playwright install chromium`, or add `--chrome-path` to use your Edge/Chrome) on Homer's own
  computer so a person can pass the check once; it stops when blocked. Each run saves into `namu-html/run-YYYYMMDD-HHMMSS/` with a `progress.csv`; if a run from the last 24 hours exists it asks whether to continue it (`--resume` / `--new` answer for you), and pages already saved are skipped; `--limit 10` saves 10 new pages per run (batches), `--start N` begins at URL N. The page names in the lists come from the links on the saved pages (not guessed). Page ranges are uneven (TJ 1~999, 1000~1999 ... 11000~12000, 12001~13000), so never build the URLs from a pattern. Gotcha: real Namu Wiki pages contain Cloudflare's `challenge-platform` script link, so that text must not be used to detect a bot check (it made the script wait for a check that was not there). `scripts/extract_songs.py` turns the saved pages (TJ / KY number lists and per-artist pages; any .html, the format is found from the page's own address) into one small CSV (source, page, artist, title, tj, ky, album, sheet, note) plus a report of anything odd; artist-page rows carry the Namu Wiki page name as the artist, to be mapped to `songs.csv` spelling; send that CSV instead of the 1 to 2 MB pages. The browser profile (`namu-html/.profile`) is private: never zip or upload it. Which TJ and KY ranges are in is listed in `README.md`
  ("Song list sources"); Homer says which pages are still to come.
- `data/songs.csv` is Homer's file. Do not add required columns without asking.
- TJ and KY are different catalogues. A TJ page gives TJ-numbered rows; a KY page only *fills* the `ky` of a row that
  already exists. A KY song with no match is **appended as a KY-only row** (no TJ number). Homer merges those
  duplicates later by hand (put the KY number on the TJ row, delete the KY-only row). Titles on TJ pages have no spaces.
- Each KY batch gets a section in `docs/ky-outstanding.md`: the page, what did not match, what clashed.

## 2. Song identity

- A song's id is its TJ number, else its KY number: `TJ007000`, `KY012345` (six digits; longer is kept whole).
  Tidying a title or an artist never changes an id. Saves and open counts live in `localStorage` (`sing-k:v1`) by id.
- Adding a TJ number to a KY-only row changes its id. `createIdResolver` (`src/core/song-ids.ts`) rewrites the old
  KY id on load. Old saves stored by title + artist are moved once on load (title first, then the artist as it was
  before the tidy). An id that matches nothing is kept, not dropped.
- **Lesson (5 Dec, saved songs vanished):** PR 42 added a KY-only twin row for many songs (same title + artist, other code).
  The resolver treated two matches as "unclear" and dropped every old title + artist save that had a twin (1,021 of 59,568 old
  ids). Twins now match the first row (the TJ one). Recent (`viewed`) is moved like Saved. After any change that adds rows
  with an existing title + artist, replay old ids against the new data before merging: old numeric ids (TJ/KY) from every
  earlier `songs.csv` all still resolve; 52 old title + artist ids with misspelled artists still match nothing and stay stored.
- Export / import use **numbers** per machine, never ids, so files survive any data change.
- The same number twice on one machine fails `data/songs.csv has no mistakes`. **Same title + artist on two rows is allowed** (owner
  decision, 30 Nov: the app's job is to show the codes, so a smooth experience beats deduping). Both rows show, each with its own
  codes, and save, open and count by their own id. Merging two rows of one song is the owner's manual choice, never automatic.

## 3. Artist rules

**Artist ids (5 Dec, owner request: one song can have several artists, each with its own country)**
- Every artist is one row of `artists.csv` with an id (`A000001`...) Ids are never reused or changed: a rename, a merge of two spellings or a country fix touches one row and every song follows. A new artist takes the next free number.
- A song lists its artists in credit order in `artist_ids`, split by `;`. The row shows their names joined by `, ` (`BTS, Duo Star`). The Artists tab and the artist modal work per id, so a song with two artists is under both.
- A song's country is its own `country` column, else the countries of its artists: the best ranked is the main one (the flag on the row), the others are extra, so the song shows under each country's filter. The Artists tab puts an artist under their own country only.
- Two artists may not share a name (case and width ignored; the test names the line). If two real artists have one name, spell one so they differ and add an alias.
- Split a credit into artists only when it is really two or more artists. A band name with `&` or `,` (`Earth, Wind & Fire`, `Hall & Oates`, `AC/DC`) is ONE artist. The one-off migration (`scripts/migrate_artist_ids.py`) split Hangul, kana and Han credits and plain commas, slashes and `feat.`, but kept every Latin `&` credit that has its own row, and every Latin credit with both `,` and `&`, whole (173, listed for the owner; some are really two artists, e.g. `Bill Medley & Jennifer Warnes`). To split one later: add the member artists, change that song's `artist_ids`, delete the credit's row (the test fails on a row with no songs).
- A member of a split credit with no country of its own took the credit's country only when every credit it appears in agreed (the script lists conflicts); a still-blank member got a country from its script (Hangul KR, kana JP, Chinese script CN; 佚名, 外国歌曲, 群星 stay blank). The same script rule gave a country to every artist that had no row in `artists.csv` yet (mostly Hangul-named artists of the KY-only songs: about 5,250 KR, 300 JP). Unverified by hand: the owner skims `country-by-script`; artists whose credits disagree are left blank (`country-conflicts`).
- **Lesson (5 Dec):** the migration gave 蔡卓妍 the script default CN, so 小酒窝 (林俊杰 TW + 蔡卓妍 HK) vanished from the HK filter. The 43 credit lines PR 44 removed carried owner decisions that the members' own rows did not (`林俊杰.蔡卓妍,HK`); a member with no row of its own must be given the country the credit had. After any migration or merge of credits, compare each song's countries before and after.
- Saved, Recent and export / import are unchanged: they use song ids and numbers, never artist ids.
- `aliases.csv` still works on names (search hints). Search reads a song's joined artist names; the Artists tab searches artist names, one entry per id.
- `Song.artist` (the joined names) is what rows show and search reads; `Song.artists` holds the artist objects. The search worker is given both files (`songs.csv` and `artists.csv`) and the Chinese-readings build reads both, because Han names now live in `artists.csv`.

**Names**
- One main display name per artist. `(Feat. X)`, `(Duet With X)`, `(With X)` leave the artist and go to the song's
  `aliases` column (still searchable).
- Variants that differ only by case, spacing or punctuation use the most common spelling in the file.
- `한글(English)` becomes the Hangul name when that artist exists alone.
- A member shown with a group (`이기광(비스트)`) is left alone.

**Merging duplicate artists (30 Nov, owner request)**
- Same artist under different names becomes one **main name**: the variant with more songs; if tied, the one with the smaller TJ number.
  A name written with a bracket (`AKMU(악뮤)`) never wins over the plain name. Songs keep their ids, so Saved, Recent and
  export / import are not affected.
- What counts as the same artist: case, spacing or punctuation only (`BIGBANG` / `Big Bang`, `T.L.C` / `TLC`); the same credit in
  another order (`김학래,임철우` / `임철우,김학래`); Traditional vs Simplified (`李玟` / `李 玟`, `倖田來未` / `倖田来未`); `The X` / `X`;
  the names on one line of `aliases.csv`; one name written with its translation (`AKMU(악뮤)`); a clear typo in a well-known
  name; the same song titles under a Latin and a Hangul name (4 or more shared titles).
- **Not merged, list for the owner:** a member with the group (`태연(소녀시대)`), a solo name with its group (`서태지` /
  `서태지와아이들`), short names that differ only by dots (`T.O.P` / `TOP`), and any pair where you are not about 90% sure.
  **Same letters is not the same artist:** `ELO` (Korean rapper) and `E.L.O` (the band) look equal once dots are dropped; check
  the song titles before merging a short name.
- If the new name makes the same title + artist appear twice, rename anyway and keep both rows with their codes (allowed, see
  section 2). Never delete a row to avoid it. The old name then disappears from the Artists tab.
- `aliases.csv` is only needed when search cannot link the names itself. Search already ignores case, spaces and punctuation and
  links Traditional / Simplified and the credit order, so those merges need no alias line. Cross-script names and translations do
  (`공일오비;015B`).
- `artists.csv`: the main name keeps its own country; if it has none, take the variant's. When two artist rows are merged, move the songs' `artist_ids` to the surviving id and delete the other row (the test `only lists artists that have songs` fails otherwise). Report every country that differed.

**Countries (`artists.csv`, `artist,country,id`)**
- **How to pick an artist's country (owner's order, 30 Nov).** Use the first step that gives an answer:
  1. The artist's own row in `artists.csv`.
  2. The country of some of the artist's songs (a song's own `country` column).
  3. A hint in the name: kana means JP, Hangul means KR (Hangul in the name wins even for a foreign artist, such as 장국영 or 카밀라 카베요).
  4. A hint in their song titles: kana means JP, Hangul means KR (60% of titles, see below).
  If several countries come up (a credit with many artists, or one artist with songs in several countries), the tie-break is
  **KR > JP > HK > TW > CN > blank**. This is a K-system, so Korea comes first.
- The country is data, never a guess in the app. A song's own `country` column overrides its artist.
- A song with several artists: the code takes each artist's country, best ranked **KR > JP > HK > TW > CN > Global** (first listed among globals) first (`artistCountries`); the song shows under all of them. Set each artist's country on their own row.
- Blank = unknown = Global, shown only under All countries. Fill a country only when you are about 90% sure.
- TJ writes Chinese titles in Simplified, so the script alone cannot tell TW, HK and CN. Use the artist, not the script.
- Rows under a comment header in `artists.csv` were inferred from TJ number ranges and may be a few percent wrong.
- Script clue (owner rule): a name with kana is JP, with Hangul is KR, and with both KR wins (a K-system: KR > JP, same as the credits rank). If an artist is still blank, titles count: JP or KR when at least 60% of their song titles use that script (Latin-only names need 2+ songs). Rows added this way sit under the "Inferred from song titles" header.

**Aliases (`aliases.csv`, `names,related`)**
- `names`: every spelling of one artist (Hangul, English, old and new names, Traditional/Simplified). `related`: members or units; the group lists their songs, not the other way round.
- Aliases are search hints, never identity keys. Two artists may share an alias (plain `Lisa` is LiSA and BLACKPINK's Lisa), so
  never drop or dedupe an alias because another artist has it. Remove an alias only when it is factually wrong (`Kary Ng` is not 范晓萱).
- Add a line when you meet an artist written two ways. The test checks the file and names the line.

## 4. How not to duplicate when adding songs

Do this for every new song, in order. Matching is by **title + mapped artist**, never by number alone.

1. **Normalise the title**: ignore case, spaces, punctuation and brackets (`Hello (Remix)` ~ `HELLO REMIX`). Keep
   version markers like `PART2`, `1998`, `Remix` in mind: they may be a different song.
2. **Map the artist to an existing artist first** (find the row in `artists.csv`, use its id; compare artists as a sorted *set*, with spaces removed). Look in `aliases.csv` and `artists.csv`, then try: reordered duos
   (`임철우,김학래` = `김학래,임철우`), romanisation (`Park Hyo Shin` = `박효신`), Traditional vs Simplified, case and
   width, `한글(English)`, feat/duet text, a group written with its member.
3. **Search the song list** for the normalised title under that artist (and under its aliases). Also look at rows
   with the same title and a *different* artist spelling: that is usually the same song.
4. **One match:** fill only the missing `tj` or `ky` on that row. Never overwrite a number that is already there.
5. **No match:** append a new row with the existing artist's id (not the source page's spelling); a new artist first gets a row in `artists.csv`. Leave unknown
   numbers empty.
6. **Anything unclear:** do not guess. Add it to a list for Homer (section 5).
7. Run `npm run test:coverage` (the data tests catch repeated rows and numbers) and say how many rows were
   filled, appended and listed.

**What went wrong in PR 22 (learn from it).** The KY matching compared the artist as written, so a reordered duo
did not match and got appended as a KY-only row. Seven such pairs are now in `songs.csv` (TJ row, then the KY-only twin):

| Title | TJ row artist (TJ) | KY-only row artist (KY) |
|---|---|---|
| 내가 | 김학래,임철우 (229) | 임철우,김학래 (1146) |
| 너만을느끼며 | 손지창,김민종 (1124) | 김민종,손지창 (1426) |
| 사랑하는이에게 | 박은옥,정태춘 (1658) | 정태춘,박은옥 (1682) |
| 사랑의대화 | 조갑경,이정석 (134) | 이정석,조갑경 (901) |
| 비오는날의수채화 | 강인원,권인하,김현식 (212) | 강인원,김현식,권인하 (894) |
| 난바람넌눈물 | 백미현,신현대 (575) | 신현대,백미현 (827) |
| 보고픈 그대얼굴 | 백미현,신현대 (17949) | 신현대,백미현 (2009) |

Fix: compare the **set** of artists (split on `,` `&` `/` `;`, sort, then compare), and normalise spaces inside names too.
The same trap shows up inside TJ pages: `李玟` vs `李 玟`, `JK김동욱` vs `JK 김동욱`, `Groovy Room` vs `GroovyRoom`. Check these
before appending anything from a new page (20001~30000 included). Homer merges the seven pairs above by hand, unless he asks otherwise.

**Lessons from building the Namu Wiki scripts (5 Dec).**
- Never guess page URLs or table layouts. URL ranges are uneven, so the lists come from the links on saved pages; table layouts differ
  per page (BADVILLAIN has only a `TJ` column, so a reader that demanded `금영` too found "no song table"). Open the real saved page
  before saying a layout is unsupported, and make columns optional instead of required.
- Find the page type from the page's own address, not the file name. Every reader change is checked by re-running the TJ and KY
  pages and comparing the row count (17,366 must stay the same).
- Each `총 수록곡 수` total row is a built-in check; a mismatch (`CHECK`) is a finding to report, never to hide.
- Test a bot-check detector against a normal page too: `challenge-platform` appears on every Namu page.
- Keep the browser profile outside run folders (a zip once carried 45 MB of it).

## 5. Conflicts and data issues

Default for all of these: **do not auto-fill, list it, let Homer decide.** List them in a GitHub issue like
[#27](https://github.com/HomerLee2016/sing-k-search/issues/27): a table of code, title, artist and the reason, with the
same table in `docs/ky-outstanding.md`. Homer picks per line: put the code on a row, add a KY-only row, or drop it.

| Situation | What to do |
|---|---|
| Same KY (or TJ) listed for two songs on the source page | Fill neither. List both lines. |
| Row would get a second code on the same machine | Keep the existing code. List the new one. |
| Source song matches several rows (same title, many artists, e.g. `가곡`) | Fill none. List it. |
| Title + artist already on another row, with the same code | Do not add a row. Mention it in the doc. |
| Title + artist already on another row, with a different code | Allowed. Add or fill as the steps say; the owner may merge the rows later. |
| Typo or odd spelling on the source page | Do not "fix" silently. Keep the page's text or list it; never change a number. |
| Placeholder rows (`-` title and artist) | Skip. Count them in the batch summary. |
| `Medley Intro` slots | Skip. Count them in the batch summary. |
| Unknown country | Leave blank. |
| Source song has no artist | A blank artist is rejected by `src/core/songs.ts`, so a label is required. Use `동요` for children's songs, `미상` for an unknown artist (with a per-song `country`: `KR`, or `ZZ` for Western). Only use `미상` when the source really shows no artist; if the source names an artist (even a songwriter credit), keep that name or ask the owner. |

## 6. Process principles

- **One PR per batch** of changes (fewer reviews). List the issues it closes, one `Closes #N` per line.
- **Wait for green CI** before calling a PR ready (PR 16 was merged before CI finished and broke `main`).
- Run `typecheck`, `test:coverage`, `build`, `playwright` in that order, and report every result.
- **UI changes:** screenshots at 390px (light and dark) plus desktop, shown in the chat, never committed. Keep
  `docs/uiux.md` current in the same PR.
- **No CI changes** for now (the repo may go private, with smaller free runners).
- **Be honest about guesses.** Say "unverified" for anything from memory (countries, aliases) and ask Homer to skim.
- Never invent song numbers. A bad row must fail `data/songs.csv has no mistakes` with its line number.

## 7. The karaoke-codes cross-check (December 2026)

Source: [benjiminii/karaoke-codes](https://github.com/benjiminii/karaoke-codes) `data/songs.csv` (MIT; 63,973 KY-only rows, mostly from kysing.kr, 313 from Namu Wiki). Homer uploaded it; credit is in Settings, the README and `data/karaoke-codes.LICENSE.txt`. Method: the same code first, then normalised title + artist set (section 4). Results and the lists left for Homer are in `docs/ky-outstanding.md` ("kysing cross-check").

- **Filled:** 23,664 `ky` numbers on rows that matched one existing row with no KY (23,589, plus 75 where several TJ rows matched: owner said one row, not two, so the KY number went to one twin, lower KY paired with lower TJ). **Appended:** 31,287 KY-only rows (31,270 with no match; 17 whose matching TJ rows already held another KY). Artists on new rows use our spelling when the name matches an existing artist (case, spacing, reorder, `aliases.csv`). `(Feat. X)` leaves the title and artist and goes to `aliases`.
- **Source titles are cut at 25 characters** (often mid-bracket, e.g. `나(드라마`; artists end in `..`). For new rows a dangling open bracket is cut off. A truncated artist keeps its `..` (not invented); a truncated credit list drops the cut name. Never adopt a source title with an open bracket or `..` over a longer one of ours.
- **Our Namu Wiki KY-only titles are the weak side:** cut at 25 characters, no spaces, and typos copied from the old book (`ALL BY MYSEIF`). Title update rule used: only KY-only rows (a TJ title wins), same artist, closed brackets, same digits, 75% alike. Anything else keeps our title and adds the source spelling to `aliases` so both are searchable.
- **Artists: do not trust either source.** 322 of 461 artist clashes were the same artist in another spelling. Only 4 were changed, where ours was plainly wrong (`THRILLER` credited to Otis Redding). Web search finds almost nothing for old Korean songs, so most "verdicts" are background knowledge; the rest stay listed. Prefer a named artist over generic labels (`경음악`, `군가`, `동요`) only with evidence.
- **Best artist name (owner, 5 Dec):** when one artist has two names, keep only the best one in `songs.csv` and put the other in `aliases.csv` so both find the songs. Best = the correct, full spelling (never a typo, an initial or a cut-off name), else the name with more songs, else the one we already had. A typo of the main name needs no alias (search tolerates it). Names with a comma or a dot between artists never go in `aliases.csv` (the comma splits the line); search already links reordered credits. Not merged: solo vs their group. A one-word generic name (`RED` / `레드`) is merged only when the two names share at least one song title (the same song under both is the evidence). A name that already mixes two artists (`Kiss`) needs a split first. 81 artists were merged this way in two passes; the list is in `docs/ky-outstanding.md`, section G. This refines section 3 ("more songs wins") so a typo can no longer win by count.
- **Same title + artist with a different KY** (111 rows) is kept as is (owner decision): the source code is not added.

## Known gaps

Where these rules and the code or scripts differ today (nothing was changed to fix them):

1. **No matching script is in the repo.** PR 22 did the KY matching with a throwaway script. `scripts/` has only the
   readings tools, so section 4 is done by hand or by a new one-off script each time.
2. **No check for repeated titles.** Since 30 Nov `parseSongs` no longer flags the same title + artist (only the same code), so
   accidental repeats from a new batch are caught only by section 4, by hand.
3. **Nothing checks artist spelling.** A new artist variant (reordered duo, romanisation, Traditional/Simplified)
   passes CI and creates a duplicate artist on the Artists tab. The 30 Nov merge cleaned the existing ones by a one-off script;
   there is no repeatable check yet, so new batches must map artists first (section 4).
4. **Blank country shows no flag, not a Global flag.** The rule is "blank = Global", but the app shows an empty slot
   (`row-flag.ts`) and only lists these songs under All countries. `ZZ` rows in `artists.csv` fall under Other.
5. **Credits are split once, at migration (5 Dec).** After that a credit is whatever `artist_ids` says; nothing splits names in the app any more (`artistMembers` is gone). A new row with two artists must list both ids by hand. 173 Latin `&` credits were kept as one artist and may really be two (see section 3).
6. **KY-only rows are never auto-merged.** Until Homer merges them by hand, a song can appear twice (once with TJ,
   once with KY). There is no list of likely pairs apart from the "Same title in list" column of `ky-outstanding.md`.
7. **Remaining TJ pages** are not yet in; the README source list says which ranges are done.
8. **`data/artists.csv` mixes hand-checked and inferred rows**, with no column saying which is which.

## Looking up artist countries online (lesson, 5 Dec)

- Fill a country only when a source is about that exact artist (check a song title matches). A source for a similar name (陈淑桦 vs 陈淑华, 林依轮 vs 林依伦) is not enough; leave blank and list it.
- Web look-ups by helpers fill only about 10% of obscure Chinese-name artists; most stay blank because nothing is found. Keep the source of every filled row (outside the repo) so the owner can check it.
- Helpers tend to skip artists silently: ask for one search per artist and a row per artist saying "not found" or "not searched".

## Owner decisions, 5 Dec (search experience beats perfect accuracy)

- The app helps users find codes; it is not a 100% accurate catalogue. When unsure, pick the more related country or the better search experience.
- Chinese-script artists with no kana/Hangul and no known country default to **CN**. Exceptions stay blank: `佚名` (unknown), `外国歌曲`, `群星` (various). Fix known TW/HK/KR acts by name as the owner spots them (e.g. F.I.R.信乐团 TW, 林俊杰 TW; for a credit of two artists from different countries the tie-break KR > JP > HK > TW > CN applies).
- A KY-only song whose source artist is a real artist is filled onto the matching TJ row (same artist, same title) instead of a new row. Only a really unknown artist gets `미상`.
- **CN default comes last (5 Dec check):** the CN default for Chinese-script names must not override the owner's order. A Han-only name with kana in its song titles is JP (181 kanji-named Japanese singers, mostly enka, had been set CN). Known TW/HK/KR acts are set by name. Re-check any new batch with: Han-only name + titles with kana or Hangul.
- Sound-effect and ceremony tracks are not added (clutter in search). Latin-name artists with no country stay blank (shown under All countries); no more online look-ups.
