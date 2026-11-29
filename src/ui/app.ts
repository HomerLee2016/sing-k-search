// The whole UI: a sticky header (brand, TJ/KY switch, settings), the search box,
// the result list, the Saved tab, and two bottom sheets (song, settings).
// Every long list (search, Saved, Recent, Artists) is shown one page at a time by the shared pager.

import { artistGroups, byArtistName, byArtistSongs, bySongArtist, bySongNumber, filterArtists, topSongs, withNumber, type ArtistGroup } from '../core/browse';
import { DEFAULT_PAGE_SIZE, fitPageSize, type SortOption } from '../core/paging';
import { COUNTRY_CHOICES, COUNTRY_NAME, choiceOf, onlyCountry, type CountryChoice } from '../core/countries';
import { addOpen, addRecent, loadPrefs, savePrefs, TEXT_SIZES, THEMES, toggleSaved, type Prefs, type TextSize, type Theme } from '../core/prefs';
import { buildIndex, search as searchSongs } from '../core/search';
import { compareSongs, listSongs, normalize } from '../core/songlist';
import { MACHINE_LABEL, MACHINE_NAME, MACHINES, type Machine, type Song, type SongList } from '../core/songs';
import { flag } from './flags';
import { icon, type IconName } from './icons';
import { createPager } from './pager';
import type { SearchClient } from './search-client';
import { applyTextSize, applyTheme, followDevice } from './theme';
import { createTransfer, savedMenuHtml } from './transfer';

/** A search that takes longer than this shows a spinner in the search box (the list stays as it was). */
export const BUSY_AFTER_MS = 300;

type Route = 'search' | 'artists' | 'top' | 'saved';
const ROUTES: readonly Route[] = ['search', 'artists', 'top', 'saved'];

const SIZE_TILE: Record<TextSize, { label: string; icon: IconName }> = {
  small: { label: 'Small', icon: 'textSmall' },
  medium: { label: 'Medium', icon: 'textMedium' },
  large: { label: 'Large', icon: 'textLarge' },
};

const THEME_TILE: Record<Theme, { label: string; icon: IconName }> = {
  light: { label: 'Light', icon: 'sun' },
  dark: { label: 'Dark', icon: 'moon' },
  device: { label: 'Device', icon: 'phone' },
};

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

// Rows per page follow the window height: whatever fits between the header and the pager. The row, sort row and
// pager heights are measured from the screen (they grow with the text size); these are only the first guess.
const ROW_HEIGHT = 53; // a row (52px) and its border
const SORT_ROW = 54; // the sort switch and its margin
const PAGER_ROW = 62; // the pager and its padding
const LIST_GAP = 12;
let fitRows = DEFAULT_PAGE_SIZE;
const rowsPerPage = () => fitRows;

export function startApp(root: HTMLElement, list: SongList, searcher: SearchClient): void {
  const songs = list.songs;
  const byId = new Map(songs.map((song) => [song.id, song]));
  // The page refers to a song by its place in the list; ids hold characters HTML cannot keep.
  const place = new Map(songs.map((song, i) => [song, String(i)]));
  const fromPlace = (value: string | undefined) => songs[Number(value ?? -1)];
  // Searching happens in a worker. `shown` is the last answer; it stays on screen until the next one arrives.
  // It holds the best songs asked for so far (as many as the pages reached), or every match when a sort or filter needs them all.
  let shown: { query: string; songs: Song[]; total: number } | undefined;
  let inFlight = false;
  let wanted: { query: string; limit: number } | undefined;
  let busyTimer = 0;
  const prefs: Prefs = loadPrefs(storage());
  let query = '';
  /** What was typed in the search box of each tab (Search keeps its own `query`). */
  const queries = { artists: '', top: '', saved: '' };
  let onlyNumbered = false;
  // One pager per tab, so each tab keeps its own page and sort while you look at another.
  const pagers = { search: createPager(rowsPerPage), artists: createPager(rowsPerPage), top: createPager(rowsPerPage), saved: createPager(rowsPerPage) };
  const pager = () => pagers[route()];
  // The artist modal: one artist's songs, with its own filter box, sort and page. Stays open while you save songs.
  // Rows per page follow the modal's height: what fits under its head, filter row and sort row, above the pager.
  const sheetRows = () => {
    const head = artistSheet.querySelector<HTMLElement>('.sheet-head');
    const row = artistSheet.querySelector<HTMLElement>('.row');
    const above = (head?.offsetHeight ?? 52) + 60 + 54 + 60; // head, filter row, sort row, pager and padding
    return fitPageSize(artistSheet.clientHeight - above, row ? row.offsetHeight + 1 : ROW_HEIGHT);
  };
  const sheetPager = createPager(sheetRows);
  let sheetArtist: { name: string; songs: Song[]; index: ReturnType<typeof buildIndex> } | undefined;
  let sheetQuery = '';
  let sheetOnlyNumbered = false;
  let toastTimer = 0;

  /** The flag-only button at the right of a search box. It opens the country list (see the menu below). */
  const countryButton = () =>
    `<button type="button" class="icon-button country" data-country aria-haspopup="listbox" aria-expanded="false" aria-label="Country: ${COUNTRY_NAME[prefs.country]}">${flag(prefs.country)}</button>`;

  /** One "filter set": the funnel, the search box and the country button. Every tab has one in the sticky header, built here,
   * so the three controls stay together and a new tab only adds a line to SETS. */
  interface FilterSet { route: Route; name: string; id: string; label: string; placeholder: string }
  const SETS: FilterSet[] = [
    { route: 'search', name: 'search', id: 'q', label: 'Search songs', placeholder: 'Title, artist, 초성 or number' },
    { route: 'artists', name: 'artist', id: 'aq', label: 'Search artists', placeholder: 'Search artists' },
    { route: 'top', name: 'recent', id: 'rq', label: 'Search recent songs', placeholder: 'Search recent' },
    { route: 'saved', name: 'saved', id: 'svq', label: 'Search saved songs', placeholder: 'Search saved' },
  ];
  const filterSetHtml = (set: FilterSet): string => `
        <div class="search-row" data-set="${set.route}" data-${set.name}-row hidden>
          <button type="button" class="icon-button filter" data-filter aria-pressed="false" aria-label="Only songs with a number">${icon('filter')}</button>
          <form class="search" role="search" data-${set.name}-form>
            ${icon('search')}
            <label class="visually-hidden" for="${set.id}">${set.label}</label>
            <input id="${set.id}" type="search" placeholder="${set.placeholder}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" />
            ${set.route === 'search' ? '<span class="busy" data-busy role="status" aria-label="Searching" hidden><span class="spinner"></span></span>' : ''}
            <button type="button" class="icon-button clear" data-clear aria-label="Clear search" hidden>${icon('close')}</button>
          </form>
          ${countryButton()}
        </div>`;

  applyTheme(prefs.theme);
  applyTextSize(prefs.textSize);
  followDevice(() => prefs.theme);

  root.innerHTML = `
    <div class="shell">
      <header class="top">
        <div class="bar">
          <a class="brand" href="#/" aria-label="Sing-K home"><span class="brand-mark">${icon('mic')}</span>Sing-K</a>
          <div class="segments" role="group" aria-label="Karaoke machine" data-machine-switch>
            ${MACHINES.map((machine) => `<button type="button" data-machine="${machine}" aria-label="${MACHINE_NAME[machine]}">${MACHINE_LABEL[machine]}</button>`).join('')}
          </div>
          <button type="button" class="icon-button" data-open-settings aria-label="Settings">${icon('gear')}</button>
        </div>
        ${SETS.map(filterSetHtml).join('')}
      </header>
      <main class="content" id="content" tabindex="-1"></main>
    </div>
    <nav class="nav" aria-label="Main">
      <div class="nav-inner">
        <a href="#/" data-nav="search">${icon('search')}<span class="nav-label">Search</span></a>
        <a href="#/artists" data-nav="artists">${icon('users')}<span class="nav-label">Artists</span></a>
        <a href="#/top" data-nav="top">${icon('history')}<span class="nav-label">Recent</span></a>
        <a href="#/saved" data-nav="saved">${icon('star')}<span class="nav-label">Saved <span class="count" data-saved-count></span></span></a>
      </div>
    </nav>
    <dialog class="sheet" id="song-sheet" aria-labelledby="song-sheet-title"></dialog>
    <dialog class="sheet artist-sheet" id="artist-sheet" aria-labelledby="artist-sheet-title"></dialog>
    <dialog class="sheet" id="settings-sheet" aria-labelledby="settings-title"></dialog>
    <dialog class="sheet" id="transfer-sheet" aria-labelledby="transfer-title"></dialog>
    <ul class="country-menu" role="listbox" aria-label="Country" data-country-menu hidden>
      ${COUNTRY_CHOICES.map((choice) => `<li role="option" tabindex="-1" data-country-choice="${choice}" aria-selected="${prefs.country === choice}">${flag(choice)}<span>${COUNTRY_NAME[choice]}</span></li>`).join('')}
    </ul>
    <div class="toast" role="status" aria-live="polite" hidden></div>`;

  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const input = $<HTMLInputElement>('#q');
  const form = $<HTMLFormElement>('[data-search-form]');
  const filterButtons = root.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const clear = $<HTMLButtonElement>('[data-search-form] [data-clear]');
  const busy = $<HTMLElement>('[data-busy]');
  const content = $<HTMLElement>('#content');
  const songSheet = $<HTMLDialogElement>('#song-sheet');
  const artistSheet = $<HTMLDialogElement>('#artist-sheet');
  const settingsSheet = $<HTMLDialogElement>('#settings-sheet');
  const transferSheet = $<HTMLDialogElement>('#transfer-sheet');
  const toast = $<HTMLElement>('.toast');

  const route = (): Route => ROUTES.find((name) => location.hash === `#/${name}`) ?? 'search';
  const persist = () => savePrefs(storage(), prefs);

  function showToast(text: string): void {
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.hidden = true), 1800);
  }

  function codeCell(song: Song): string {
    const code = song[prefs.machine];
    return code ? `<span class="code">${code}</span>` : `<span class="code none" title="No ${MACHINE_LABEL[prefs.machine]} number">—</span>`;
  }

  /** A small flag before the artist. Only when it tells you something: a known country other than Korea, while the list is not already one country. */
  function songFlag(song: Song): string {
    const mixed = prefs.country === 'all';
    return mixed && song.country && song.country !== 'KR' ? `<span class="row-flag" role="img" aria-label="${COUNTRY_NAME[choiceOf(song.country) as CountryChoice]}">${flag(song.country)}</span>` : '';
  }

  function row(song: Song, n: number, ranked = false): string {
    const saved = prefs.saved.includes(song.id);
    const name = escape(song.title);
    const rank = ranked ? `<span class="rank" aria-hidden="true">${n}</span>` : '';
    return `<li class="row" data-song="${place.get(song)}">
      <button type="button" class="row-open" data-open aria-label="${ranked ? `${n}. ` : ''}${name} by ${escape(song.artist)}, ${MACHINE_LABEL[prefs.machine]} ${song[prefs.machine] || 'no number'}">
        ${rank}<span class="row-main"><span class="row-title">${name}</span><span class="row-sub">${songFlag(song)}${escape(song.artist)}</span></span>
        ${codeCell(song)}
      </button>
      <button type="button" class="icon-button star" data-star aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${name}">${icon('star')}</button>
    </li>`;
  }

  /** How song lists can be ordered. `first` is the tab's own order (best match, saved order, most opened). */
  const songSorts = (first: string): SortOption<Song>[] => [
    { id: 'first', label: first },
    { id: 'title', label: 'Title', compare: compareSongs },
    { id: 'artist', label: 'Artist', compare: bySongArtist },
    { id: 'number', label: 'No.', compare: bySongNumber(prefs.machine) },
  ];

  /** One page of songs. `key` names the list, so a new query, tab, sort or machine starts at page 1.
   * `total` is for a list loaded only as far as the reader has gone (the best matches in order). */
  function songList(items: Song[], key: string, label: string, first: string, ranked = false, total = items.length, after = ''): string {
    const own = pager();
    const page = own.show(`${key}:${prefs.machine}`, items, songSorts(first), total);
    const rank = new Map(items.map((song, i) => [song, i + 1]));
    const rows = page.items.map((song) => row(song, (ranked ? rank.get(song) : 0) as number, ranked)).join('');
    return `${own.tools(after)}<ul class="list" data-results aria-label="${label}">${rows}</ul>${own.bar(page)}`;
  }

  function notices(): string {
    const notice = list.notice ? `<p class="notice" data-notice>${escape(list.notice)}</p>` : '';
    const errors = list.errors.length
      ? `<p class="notice error" data-data-errors>Song list has ${list.errors.length} problem(s): ${escape(list.errors.slice(0, 3).join(' '))}</p>`
      : '';
    return notice + errors;
  }

  /** The filter button: leave out songs without a number on the selected machine. Remembered, so a redraw does not filter (and sort) again. */
  let matchMemo: { from: Song[]; machine: Machine; country: CountryChoice; numbered: boolean; out: Song[] } | undefined;
  function matching(found: Song[]): Song[] {
    if (!onlyNumbered && prefs.country === 'all') return found;
    if (matchMemo && matchMemo.from === found && matchMemo.machine === prefs.machine && matchMemo.country === prefs.country && matchMemo.numbered === onlyNumbered) return matchMemo.out;
    const inCountry = onlyCountry(found, prefs.country);
    matchMemo = { from: found, machine: prefs.machine, country: prefs.country, numbered: onlyNumbered, out: onlyNumbered ? withNumber(inCountry, prefs.machine) : inCountry };
    return matchMemo.out;
  }

  /** The best-match order needs only the songs up to the page reached. A sort or the filter needs every match. */
  const everything = () => onlyNumbered || prefs.country !== 'all' || !['', 'first'].includes(pagers.search.sort());
  const wantLimit = () => (everything() ? Infinity : Math.max(pagers.search.want(), rowsPerPage()));
  /** True when the answer on hand holds what the page needs. Until then the list stays as it was. */
  const ready = () => !shown || (shown.query === query && shown.songs.length >= Math.min(wantLimit(), shown.total));

  function allSongsView(): string {
    const label = `All songs (${songs.length})`;
    const key = `search:${onlyNumbered}:${prefs.country}:`;
    if (everything()) return songList(matching(songs), key, label, 'A–Z');
    return songList(listSongs(songs, wantLimit()).songs, key, label, 'A–Z', false, songs.length);
  }

  function searchView(): string {
    if (query.trim() === '') {
      const recent = prefs.recent.length
        ? `<div class="chips" aria-label="Recent searches">${prefs.recent.map((text) => `<button type="button" class="chip" data-recent="${escape(text)}">${escape(text)}</button>`).join('')}<button type="button" class="icon-button chip-clear" data-clear-recent aria-label="Clear recent searches">${icon('close')}</button></div>`
        : '';
      return notices() + recent + allSongsView();
    }
    // While the next answer is on its way, the last one stays on screen.
    if (!shown) return allSongsView();
    if (shown.total === 0) {
      return `<div class="empty" data-no-results><h2>No match</h2><p>Try fewer letters, or 초성 like ㄱㅊ.</p></div>`;
    }
    const found = matching(shown.songs);
    const count = everything() ? found.length : shown.total;
    if (count === 0) return `<div class="empty" data-no-results><h2>No match</h2><p>Try fewer letters, or 초성 like ㄱㅊ.</p></div>`;
    return songList(found, `search:${onlyNumbered}:${prefs.country}:${shown.query}`, `${count} ${count === 1 ? 'song' : 'songs'}`, 'Best', false, count);
  }

  /** The filter set applied to a short list (Saved, Recent): the country, the funnel, then the search box. The order is kept. */
  function narrowed(items: Song[], text: string): Song[] {
    const inCountry = onlyCountry(items, prefs.country);
    const kept = onlyNumbered ? withNumber(inCountry, prefs.machine) : inCountry;
    if (!text.trim()) return kept;
    const found = new Set(searchSongs(buildIndex(kept), text));
    return kept.filter((song) => found.has(song));
  }

  const savedSongs = () => prefs.saved.map((id) => byId.get(id)).filter((song): song is Song => Boolean(song));

  function savedView(): string {
    const all = savedSongs();
    // Import must work with nothing saved, so the menu gets a row of its own when there is no list.
    const menuRow = `<div class="sorts-row menu-only">${savedMenuHtml()}</div>`;
    if (all.length === 0) {
      return `${menuRow}<div class="empty" data-saved-empty>${icon('star')}<h2>Nothing saved</h2><p>Tap ☆ on a song to keep it here.</p></div>`;
    }
    const items = narrowed(all, queries.saved);
    if (items.length === 0) return `${menuRow}<div class="empty" data-saved-no-match><h2>No match</h2><p>Nothing saved matches.</p></div>`;
    return songList(items, `saved:${onlyNumbered}:${prefs.country}:${queries.saved}`, `Saved songs (${items.length})`, 'Saved', false, items.length, savedMenuHtml());
  }

  // Grouping: every artist once, with a song count. A search box and the shared sort switch sit on top; a tap searches that artist.
  // One list of artists per country choice, made the first time it is needed.
  const artistsMade = new Map<string, ArtistGroup[]>();
  const allArtists = (): ArtistGroup[] => {
    // With the funnel on, only songs with a number on this machine count, so the key holds the machine too.
    const key = `${prefs.country}:${onlyNumbered ? prefs.machine : ''}`;
    let groups = artistsMade.get(key);
    if (!groups) {
      const inCountry = onlyCountry(songs, prefs.country);
      artistsMade.set(key, (groups = artistGroups(onlyNumbered ? withNumber(inCountry, prefs.machine) : inCountry)));
    }
    return groups;
  };
  const ARTIST_SORTS: SortOption<ArtistGroup>[] = [
    { id: 'name', label: 'A–Z', compare: byArtistName },
    { id: 'count', label: 'Songs', compare: byArtistSongs },
  ];

  function artistList(): string {
    const groups = filterArtists(allArtists(), queries.artists);
    const page = pagers.artists.show(`artists:${onlyNumbered}:${prefs.country}:${queries.artists}`, groups, ARTIST_SORTS);
    if (groups.length === 0) return `<div class="empty" data-no-artists><h2>No artist</h2><p>Try fewer letters, or 초성 like ㅇㅇㅇ.</p></div>`;
    return `<ul class="list" data-artists aria-label="Artists (${groups.length})">${page.items
      .map(
        (group) => `<li class="row"><button type="button" class="row-open" data-artist="${escape(group.artist)}" aria-label="${escape(group.artist)}, ${group.count} ${group.count === 1 ? 'song' : 'songs'}">
          <span class="row-main"><span class="row-title">${escape(group.artist)}</span></span><span class="count big">${group.count}</span></button></li>`,
      )
      .join('')}</ul>${pagers.artists.bar(page)}`;
  }

  // Same structure as the Search tab: the search row lives in the sticky header (see `data-artist-row`), the sort row opens the list.
  function artistsView(): string {
    const list = artistList(); // first: it tells the pager which sorts exist
    return `${pagers.artists.tools()}<div data-artist-list>${list}</div>`;
  }

  // Recent tab (route id stays 'top' so old links and saved sort choices keep working): songs opened on this phone, most opened first.
  function topView(): string {
    const all = topSongs(songs, prefs.opens);
    if (all.length === 0) {
      return `<div class="empty" data-top-empty>${icon('history')}<h2>No recent songs yet</h2><p>Songs you open show up here.</p></div>`;
    }
    const items = narrowed(all, queries.top);
    if (items.length === 0) return `<div class="empty" data-top-no-match><h2>No match</h2><p>Nothing here matches.</p></div>`;
    return songList(items, `top:${onlyNumbered}:${prefs.country}:${queries.top}`, `Recent songs (${items.length})`, 'Recent', true);
  }

  const VIEWS: Record<Route, () => string> = { search: searchView, artists: artistsView, top: topView, saved: savedView };

  function render(): void {
    const current = route();
    root.querySelectorAll<HTMLElement>('[data-set]').forEach((set) => (set.hidden = set.dataset.set !== current));
    filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(onlyNumbered)));
    root.querySelectorAll<HTMLElement>('[data-country-menu] [data-country-choice]').forEach((option) => {
      option.setAttribute('aria-selected', String(option.dataset.countryChoice === prefs.country));
    });
    clear.hidden = query === '';
    const waiting = current === 'search' && query.trim() !== '' && !ready();
    if (waiting) {
      // The page asked for songs the last answer does not hold (the next page, or a sort): ask, and keep the list as it is meanwhile.
      if (!inFlight && !wanted) requestSearch();
    } else {
      content.innerHTML = VIEWS[current]();
      content.dataset.query = query.trim() === '' ? query : (shown?.query ?? ''); // the query the list on screen answers; lets tests wait for the search
    }
    root.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => {
      if (link.dataset.nav === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    root.querySelectorAll<HTMLButtonElement>('[data-machine]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.machine === prefs.machine));
    });
    const count = $<HTMLElement>('[data-saved-count]');
    count.textContent = String(prefs.saved.filter((id) => byId.has(id)).length);
    count.hidden = count.textContent === '0';
  }

  // One question to the worker at a time. If more keys are typed meanwhile, only the newest is asked next.
  function ask(): void {
    if (inFlight || !wanted) return;
    const { query: asked, limit: askedLimit } = wanted;
    wanted = undefined;
    inFlight = true;
    void searcher.search(asked, askedLimit).then((answer) => {
      inFlight = false;
      shown = { query: asked, songs: answer.positions.map((at) => songs[at]), total: answer.total };
      if (wanted) ask();
      else {
        window.clearTimeout(busyTimer);
        busy.hidden = true;
      }
      render();
    });
  }

  function requestSearch(): void {
    if (query.trim() === '') {
      wanted = undefined;
      window.clearTimeout(busyTimer);
      busy.hidden = true;
      render();
      return;
    }
    wanted = { query, limit: wantLimit() };
    window.clearTimeout(busyTimer);
    busyTimer = window.setTimeout(() => (busy.hidden = false), BUSY_AFTER_MS);
    ask();
  }

  function setQuery(text: string): void {
    query = text;
    input.value = text;
    clear.hidden = text === '';
    pagers.search.reset();
    requestSearch();
    window.scrollTo({ top: 0 });
  }

  function showArtist(artist: string): void {
    if (route() !== 'search') location.hash = '#/';
    setQuery(artist);
  }

  // Artist modal: tap an artist, then pick several songs without leaving the Artists tab.
  function artistSheetList(): string {
    const all = sheetQuery.trim() ? searchSongs(sheetArtist!.index, sheetQuery) : sheetArtist!.songs;
    const items = sheetOnlyNumbered ? withNumber(all, prefs.machine) : all;
    const page = sheetPager.show(`${sheetArtist!.name}:${sheetQuery}:${sheetOnlyNumbered}:${prefs.machine}`, items, songSorts('A–Z'));
    const rows = page.items.map((song) => row(song, 0)).join('');
    const body = items.length ? `<ul class="list" data-sheet-results aria-label="${escape(sheetArtist!.name)} songs (${items.length})">${rows}</ul>` : `<div class="empty"><h2>No song</h2></div>`;
    return `${sheetPager.tools()}${body}${sheetPager.bar(page)}`;
  }

  function fillArtistSheet(): void {
    artistSheet.innerHTML = `
      <div class="sheet-head">
        <button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>
        <h2 id="artist-sheet-title">${escape(sheetArtist!.name)}</h2>
      </div>
      <div class="sheet-list">
        <div class="search-row">
          <button type="button" class="icon-button filter" data-sheet-filter aria-pressed="${sheetOnlyNumbered}" aria-label="Only songs with a number">${icon('filter')}</button>
          <form class="search" role="search" data-sheet-form>
            ${icon('search')}
            <label class="visually-hidden" for="sq">Search ${escape(sheetArtist!.name)} songs</label>
            <input id="sq" type="search" value="${escape(sheetQuery)}" placeholder="Title, 초성 or number" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" />
          </form>
        </div>
        <div data-sheet-body>${artistSheetList()}</div>
      </div>`;
  }

  function openArtist(name: string): void {
    const songsOf = songs.filter((song) => normalize(song.artist) === normalize(name));
    sheetArtist = { name, songs: songsOf, index: buildIndex(songsOf) };
    sheetQuery = '';
    sheetPager.reset();
    fillArtistSheet();
    artistSheet.showModal();
    fillArtistSheet(); // again, now that the modal has a height to fit rows to
  }

  const redrawArtistSheet = () => {
    artistSheet.querySelector('[data-sheet-body]')!.innerHTML = artistSheetList();
  };

  artistSheet.addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    sheetQuery = event.target.value;
    sheetPager.reset();
    redrawArtistSheet();
  });
  artistSheet.addEventListener('submit', (event) => {
    event.preventDefault();
    artistSheet.querySelector('input')?.blur();
  });
  artistSheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const songEl = target.closest<HTMLElement>('[data-song]');
    const song = songEl ? fromPlace(songEl.dataset.song) : undefined;
    if (song && target.closest('[data-star]')) {
      toggleStar(song);
      render();
      redrawArtistSheet();
    } else if (song && target.closest('[data-open]')) {
      openSong(song);
    } else if (target.closest('[data-sheet-filter]')) {
      sheetOnlyNumbered = !sheetOnlyNumbered;
      sheetPager.reset();
      artistSheet.querySelector('[data-sheet-filter]')!.setAttribute('aria-pressed', String(sheetOnlyNumbered));
      redrawArtistSheet();
    } else if (sheetPager.handle(target)) {
      redrawArtistSheet();
      sheetPager.focus(artistSheet);
    }
  });

  function toggleStar(song: Song): void {
    const was = prefs.saved.includes(song.id);
    prefs.saved = toggleSaved(prefs.saved, song.id);
    persist();
    showToast(was ? 'Removed from Saved' : 'Saved');
  }

  function openSong(song: Song): void {
    if (route() === 'search' && query.trim()) prefs.recent = addRecent(prefs.recent, query);
    prefs.opens = addOpen(prefs.opens, song.id);
    persist();
    fillSongSheet(song);
    songSheet.showModal();
  }

  function keys(code: string): string {
    const long = code.length > 5 ? ' long' : '';
    return `<div class="keys${long}" aria-hidden="true">${[...code].map((digit) => `<span class="key">${digit}</span>`).join('')}</div>`;
  }

  function fillSongSheet(song: Song): void {
    const machine = prefs.machine;
    const other: Machine = machine === 'tj' ? 'ky' : 'tj';
    const code = song[machine];
    const saved = prefs.saved.includes(song.id);
    songSheet.dataset.song = place.get(song);
    songSheet.innerHTML = `
      <div class="sheet-head">
        <button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>
        <span></span><span></span>
      </div>
      <div class="sheet-body">
        <p class="song-title" id="song-sheet-title">${escape(song.title)}</p>
        <p class="song-artist">${escape(song.artist)}</p>
        ${song.aliases.length ? `<p class="song-aliases">${escape(song.aliases.join(' · '))}</p>` : ''}
        <div class="big-code" data-big-code>
          <div class="big-code-label">${MACHINE_LABEL[machine]}</div>
          ${code ? `${keys(code)}<span class="visually-hidden">${code}</span>` : `<div class="none">No ${MACHINE_LABEL[machine]} number</div>`}
        </div>
        <div class="other-code"><span>${MACHINE_LABEL[other]}</span><strong>${song[other] || '—'}</strong></div>
        <div class="sheet-actions">
          <button type="button" class="button${saved ? '' : ' primary'}" data-sheet-star aria-pressed="${saved}">${icon('star')}<span>${saved ? 'Saved' : 'Save'}</span></button>
          <button type="button" class="button" data-by-artist>${icon('user')}<span>Same artist</span></button>
        </div>
      </div>`;
  }

  function fillSettings(): void {
    settingsSheet.innerHTML = `
      <div class="sheet-head">
        <button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>
        <h2 id="settings-title">Settings</h2><span></span>
      </div>
      <div class="sheet-body">
        <span class="field-label" id="theme-label">Appearance</span>
        <div class="tiles" role="radiogroup" aria-labelledby="theme-label">
          ${THEMES.map((theme) => `<button type="button" class="tile" role="radio" data-theme-choice="${theme}" aria-checked="${prefs.theme === theme}">${icon(THEME_TILE[theme].icon)}<span>${THEME_TILE[theme].label}</span></button>`).join('')}
        </div>
        <span class="field-label" id="size-label">Text size</span>
        <div class="tiles" role="radiogroup" aria-labelledby="size-label">
          ${TEXT_SIZES.map((size) => `<button type="button" class="tile" role="radio" data-size-choice="${size}" aria-checked="${prefs.textSize === size}">${icon(SIZE_TILE[size].icon)}<span>${SIZE_TILE[size].label}</span></button>`).join('')}
        </div>
        <div class="about" data-about>
          <p>Unofficial, non-commercial fan tool. Not affiliated with TJ Media or Keumyoung (KY).</p>
          <p>Numbers come from community sources such as Namu Wiki (CC BY-NC-SA 2.0 KR) and may be wrong or out of date. Check on the machine or in the official TJ / KY app.</p>
          <p>Song titles, artist names and trademarks belong to their owners.</p>
          <p>Takedown or corrections: open an issue at github.com/HomerLee2016/sing-k-search/issues</p>
        </div>
      </div>`;
  }

  // Sheets close by the X, Escape (built in) or a tap on the dimmed backdrop.
  for (const sheet of [songSheet, settingsSheet, transferSheet, artistSheet]) {
    sheet.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target === sheet || target.closest('[data-close]')) sheet.close();
    });
  }

  // Saved tab: the kebab menu with Export and Import (src/ui/transfer.ts).
  const transfer = createTransfer({ content, sheet: transferSheet, prefs, songs, savedSongs, changed: () => (persist(), render()) });

  songSheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const song = fromPlace(songSheet.dataset.song);
    if (!song) return;
    if (target.closest('[data-sheet-star]')) {
      toggleStar(song);
      fillSongSheet(song);
      render();
    } else if (target.closest('[data-by-artist]')) {
      songSheet.close();
      showArtist(song.artist);
    }
  });

  settingsSheet.addEventListener('click', (event) => {
    const size = (event.target as HTMLElement).closest<HTMLElement>('[data-size-choice]');
    if (size) {
      prefs.textSize = size.dataset.sizeChoice as TextSize;
      persist();
      applyTextSize(prefs.textSize);
      fillSettings();
      settingsSheet.querySelector<HTMLElement>(`[data-size-choice="${prefs.textSize}"]`)?.focus();
      refit();
      return;
    }
    const choice = (event.target as HTMLElement).closest<HTMLElement>('[data-theme-choice]');
    if (!choice) return;
    prefs.theme = choice.dataset.themeChoice as Theme;
    persist();
    applyTheme(prefs.theme);
    fillSettings();
    settingsSheet.querySelector<HTMLElement>(`[data-theme-choice="${prefs.theme}"]`)?.focus();
  });

  $<HTMLButtonElement>('[data-open-settings]').addEventListener('click', () => {
    fillSettings();
    settingsSheet.showModal();
  });

  $<HTMLElement>('[data-machine-switch]').addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-machine]');
    if (!button || button.dataset.machine === prefs.machine) return;
    prefs.machine = button.dataset.machine as Machine;
    persist();
    render();
  });

  // The country list: one floating menu under whichever flag button was tapped. Closes on a pick, a tap outside or Escape.
  const menu = $<HTMLElement>('[data-country-menu]');
  let menuOwner: HTMLElement | undefined;
  function closeMenu(focusButton = false): void {
    menu.hidden = true;
    menuOwner?.setAttribute('aria-expanded', 'false');
    if (focusButton) menuOwner?.focus();
    menuOwner = undefined;
  }
  function openMenu(button: HTMLElement): void {
    menuOwner = button;
    button.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    const at = button.getBoundingClientRect();
    menu.style.top = `${at.bottom + 6}px`;
    menu.style.right = `${Math.max(8, document.documentElement.clientWidth - at.right)}px`;
    menu.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }
  function pickCountry(choice: CountryChoice): void {
    closeMenu(true);
    if (choice === prefs.country) return;
    prefs.country = choice;
    persist();
    Object.values(pagers).forEach((pager) => pager.reset());
    root.querySelectorAll<HTMLElement>('[data-country]').forEach((button) => {
      button.innerHTML = flag(choice);
      button.setAttribute('aria-label', `Country: ${COUNTRY_NAME[choice]}`);
    });
    showToast(COUNTRY_NAME[choice]);
    if (route() === 'search') requestSearch();
    render();
  }
  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLElement>('[data-country]');
    const option = target.closest<HTMLElement>('[data-country-choice]');
    if (option) pickCountry(option.dataset.countryChoice as CountryChoice);
    else if (button) {
      const wasOpen = !menu.hidden && menuOwner === button;
      closeMenu();
      if (!wasOpen) openMenu(button);
    } else if (!menu.hidden) closeMenu();
  });
  menu.addEventListener('keydown', (event) => {
    const options = [...menu.querySelectorAll<HTMLElement>('[data-country-choice]')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') options[(at + 1) % options.length].focus();
    else if (event.key === 'ArrowUp') options[(at - 1 + options.length) % options.length].focus();
    else if (event.key === 'Enter' || event.key === ' ') pickCountry((document.activeElement as HTMLElement).dataset.countryChoice as CountryChoice);
    else return;
    event.preventDefault();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) closeMenu(true);
  });

  filterButtons.forEach((button) =>
    button.addEventListener('click', () => {
      onlyNumbered = !onlyNumbered;
      showToast(onlyNumbered ? `Only songs with a ${MACHINE_LABEL[prefs.machine]} number` : 'All songs');
      Object.values(pagers).forEach((pager) => pager.reset());
      render();
    }),
  );

  input.addEventListener('input', () => {
    query = input.value;
    clear.hidden = query === '';
    pagers.search.reset();
    requestSearch();
  });
  // The keyboard's Search key only hides the keyboard; results are already live.
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    input.blur();
  });
  clear.addEventListener('click', () => {
    setQuery('');
    input.focus();
  });
  // The other tabs: typing filters that tab's list. Artists redraws only the list, so the box keeps focus.
  for (const set of SETS.filter((one) => one.route !== 'search')) {
    const tab = set.route as keyof typeof queries;
    const box = $<HTMLInputElement>(`#${set.id}`);
    const clearButton = $<HTMLButtonElement>(`[data-${set.name}-form] [data-clear]`);
    const apply = (): void => {
      queries[tab] = box.value;
      clearButton.hidden = box.value === '';
      Object.values(pagers).forEach((pager) => pager.reset());
      if (tab === 'artists') content.querySelector('[data-artist-list]')!.innerHTML = artistList();
      else render();
    };
    box.addEventListener('input', apply);
    clearButton.addEventListener('click', () => {
      box.value = '';
      apply();
      box.focus();
    });
    $<HTMLFormElement>(`[data-${set.name}-form]`).addEventListener('submit', (event) => {
      event.preventDefault();
      box.blur();
    });
  }
  // Scrolling the list on a phone hides the keyboard so more rows fit.
  content.addEventListener('touchstart', () => {
    if (document.activeElement === input) input.blur();
  }, { passive: true });

  content.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (transfer.handle(target)) return;
    const songEl = target.closest<HTMLElement>('[data-song]');
    const song = songEl ? fromPlace(songEl.dataset.song) : undefined;
    if (song && target.closest('[data-star]')) {
      toggleStar(song);
      render();
    } else if (song && target.closest('[data-open]')) {
      openSong(song);
    } else if (target.closest<HTMLElement>('[data-artist]')) {
      openArtist(target.closest<HTMLElement>('[data-artist]')?.dataset.artist ?? '');
    } else if (pager().handle(target)) {
      render();
      pager().focus(content);
      window.scrollTo({ top: 0 });
    } else if (target.closest('[data-clear-recent]')) {
      prefs.recent = [];
      persist();
      render();
    } else {
      const recent = target.closest<HTMLElement>('[data-recent]');
      if (recent) setQuery(recent.dataset.recent ?? '');
    }
  });

  window.addEventListener('hashchange', () => {
    songSheet.close();
    settingsSheet.close();
    transferSheet.close();
    artistSheet.close();
    render();
    window.scrollTo({ top: 0 });
  });

  // Measured when the app opens and when the window changes, but not while typing: the phone keyboard
  // shrinks the window and must not change the page size under your fingers.
  function measure(): void {
    const header = $<HTMLElement>('.top').offsetHeight;
    const nav = $<HTMLElement>('.nav').offsetHeight;
    // Real heights when the screen shows them (rows, the sort row and the pager grow with the text size), else a first guess.
    const row = content.querySelector<HTMLElement>('.row');
    const tools = content.querySelector<HTMLElement>('.sorts-row');
    const bar = content.querySelector<HTMLElement>('.pager');
    const rowHeight = row ? row.offsetHeight + 1 : ROW_HEIGHT;
    const toolsHeight = tools ? tools.offsetHeight + 10 : SORT_ROW;
    const barHeight = bar ? bar.offsetHeight : PAGER_ROW;
    fitRows = fitPageSize(window.innerHeight - header - nav - toolsHeight - barHeight - LIST_GAP, rowHeight);
  }

  /** Measure, redraw, and measure once more: the first redraw can change the row heights (a new text size). */
  function refit(): void {
    measure();
    render();
    const was = fitRows;
    measure();
    if (fitRows !== was) render();
  }
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    const typing = document.activeElement instanceof HTMLInputElement;
    if (typing && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    refit();
  });

  render();
  refit();
  if (window.matchMedia('(pointer: fine)').matches) input.focus();
}
