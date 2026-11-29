// The whole UI: a sticky header (brand, TJ/KY switch, settings), the search box,
// the result list, the Saved tab, and two bottom sheets (song, settings).

import { artistGroups, topSongs } from '../core/browse';
import { addOpen, addRecent, loadPrefs, savePrefs, THEMES, toggleSaved, type Prefs, type Theme } from '../core/prefs';
import { listSongs } from '../core/search';
import { MACHINE_LABEL, MACHINE_NAME, MACHINES, type Machine, type Song, type SongList } from '../core/songs';
import { icon, type IconName } from './icons';
import type { SearchClient } from './search-client';
import { applyTheme, followDevice } from './theme';

/** Rows shown at first, and added by each "Show more". */
export const PAGE_SIZE = 50;

/** A search that takes longer than this shows a spinner in the search box (the list stays as it was). */
export const BUSY_AFTER_MS = 300;

type Route = 'search' | 'artists' | 'top' | 'saved';
const ROUTES: readonly Route[] = ['search', 'artists', 'top', 'saved'];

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

export function startApp(root: HTMLElement, list: SongList, searcher: SearchClient): void {
  const songs = list.songs;
  const byId = new Map(songs.map((song) => [song.id, song]));
  // The page refers to a song by its place in the list; ids hold characters HTML cannot keep.
  const place = new Map(songs.map((song, i) => [song, String(i)]));
  const fromPlace = (value: string | undefined) => songs[Number(value ?? -1)];
  // Searching happens in a worker. `shown` is the last answer; it stays on screen until the next one arrives.
  let shown: { query: string; songs: Song[]; total: number } | undefined;
  let inFlight = false;
  let wanted: { query: string; limit: number } | undefined;
  let busyTimer = 0;
  const prefs: Prefs = loadPrefs(storage());
  let query = '';
  let limit = PAGE_SIZE;
  let toastTimer = 0;

  applyTheme(prefs.theme);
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
        <form class="search" role="search" data-search-form>
          ${icon('search')}
          <label class="visually-hidden" for="q">Search songs</label>
          <input id="q" type="search" placeholder="Title, artist, 초성 or number" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" />
          <span class="busy" data-busy role="status" aria-label="Searching" hidden><span class="spinner"></span></span>
          <button type="button" class="icon-button clear" data-clear aria-label="Clear search" hidden>${icon('close')}</button>
        </form>
      </header>
      <main class="content" id="content" tabindex="-1"></main>
    </div>
    <nav class="nav" aria-label="Main">
      <div class="nav-inner">
        <a href="#/" data-nav="search">${icon('search')}<span class="nav-label">Search</span></a>
        <a href="#/artists" data-nav="artists">${icon('users')}<span class="nav-label">Artists</span></a>
        <a href="#/top" data-nav="top">${icon('trophy')}<span class="nav-label">Top</span></a>
        <a href="#/saved" data-nav="saved">${icon('star')}<span class="nav-label">Saved <span class="count" data-saved-count></span></span></a>
      </div>
    </nav>
    <dialog class="sheet" id="song-sheet" aria-labelledby="song-sheet-title"></dialog>
    <dialog class="sheet" id="settings-sheet" aria-labelledby="settings-title"></dialog>
    <div class="toast" role="status" aria-live="polite" hidden></div>`;

  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const input = $<HTMLInputElement>('#q');
  const form = $<HTMLFormElement>('[data-search-form]');
  const clear = $<HTMLButtonElement>('[data-clear]');
  const busy = $<HTMLElement>('[data-busy]');
  const content = $<HTMLElement>('#content');
  const songSheet = $<HTMLDialogElement>('#song-sheet');
  const settingsSheet = $<HTMLDialogElement>('#settings-sheet');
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

  function row(song: Song, i: number, ranked = false): string {
    const saved = prefs.saved.includes(song.id);
    const name = escape(song.title);
    const rank = ranked ? `<span class="rank" aria-hidden="true">${i + 1}</span>` : '';
    return `<li class="row" data-song="${place.get(song)}">
      <button type="button" class="row-open" data-open aria-label="${ranked ? `${i + 1}. ` : ''}${name} by ${escape(song.artist)}, ${MACHINE_LABEL[prefs.machine]} ${song[prefs.machine] || 'no number'}">
        ${rank}<span class="row-main"><span class="row-title">${name}</span><span class="row-sub">${escape(song.artist)}</span></span>
        ${codeCell(song)}
      </button>
      <button type="button" class="icon-button star" data-star aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${name}">${icon('star')}</button>
    </li>`;
  }

  function songList(items: Song[], label: string, ranked = false, total = items.length): string {
    const shown = items.slice(0, limit);
    const more = total > shown.length ? `<button type="button" class="more" data-more>Show more (${total - shown.length})</button>` : '';
    return `<ul class="list" data-results aria-label="${label}">${shown.map((song, i) => row(song, i, ranked)).join('')}</ul>${more}`;
  }

  function notices(): string {
    const notice = list.notice ? `<p class="notice" data-notice>${escape(list.notice)}</p>` : '';
    const errors = list.errors.length
      ? `<p class="notice error" data-data-errors>Song list has ${list.errors.length} problem(s): ${escape(list.errors.slice(0, 3).join(' '))}</p>`
      : '';
    return notice + errors;
  }

  function searchView(): string {
    if (query.trim() === '') {
      const recent = prefs.recent.length
        ? `<div class="chips" aria-label="Recent searches">${prefs.recent.map((text) => `<button type="button" class="chip" data-recent="${escape(text)}">${escape(text)}</button>`).join('')}<button type="button" class="icon-button chip-clear" data-clear-recent aria-label="Clear recent searches">${icon('close')}</button></div>`
        : '';
      return notices() + recent + songList(listSongs(songs, limit).songs, `All songs (${songs.length})`, false, songs.length);
    }
    // While the next answer is on its way, the last one stays on screen.
    if (!shown) return songList(listSongs(songs, limit).songs, `All songs (${songs.length})`, false, songs.length);
    if (shown.total === 0) {
      return `<div class="empty" data-no-results><h2>No match</h2><p>Try fewer letters, or 초성 like ㄱㅊ.</p></div>`;
    }
    return songList(shown.songs, `${shown.total} ${shown.total === 1 ? 'song' : 'songs'}`, false, shown.total);
  }

  function savedView(): string {
    const items = prefs.saved.map((id) => byId.get(id)).filter((song): song is Song => Boolean(song));
    if (items.length === 0) {
      return `<div class="empty" data-saved-empty>${icon('star')}<h2>Nothing saved</h2><p>Tap ☆ on a song to keep it here.</p></div>`;
    }
    return songList(items, `Saved songs (${items.length})`);
  }

  // Grouping: every artist once, with a song count. Tapping one searches that artist.
  function artistsView(): string {
    const groups = artistGroups(songs);
    return `<ul class="list" data-artists aria-label="Artists (${groups.length})">${groups
      .map(
        (group) => `<li class="row"><button type="button" class="row-open" data-artist="${escape(group.artist)}" aria-label="${escape(group.artist)}, ${group.count} ${group.count === 1 ? 'song' : 'songs'}">
          <span class="row-main"><span class="row-title">${escape(group.artist)}</span></span><span class="count big">${group.count}</span></button></li>`,
      )
      .join('')}</ul>`;
  }

  // Ranking: the songs you open most on this phone.
  function topView(): string {
    const items = topSongs(songs, prefs.opens);
    if (items.length === 0) {
      return `<div class="empty" data-top-empty>${icon('trophy')}<h2>No top songs yet</h2><p>Songs you open most rank here.</p></div>`;
    }
    return songList(items, `Top songs (${items.length})`, true);
  }

  const VIEWS: Record<Route, () => string> = { search: searchView, artists: artistsView, top: topView, saved: savedView };

  function render(): void {
    const current = route();
    form.hidden = current !== 'search';
    clear.hidden = query === '';
    content.innerHTML = VIEWS[current]();
    content.dataset.query = query.trim() === '' ? query : (shown?.query ?? ''); // the query the list on screen answers; lets tests wait for the search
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
    wanted = { query, limit };
    window.clearTimeout(busyTimer);
    busyTimer = window.setTimeout(() => (busy.hidden = false), BUSY_AFTER_MS);
    ask();
  }

  function setQuery(text: string): void {
    query = text;
    input.value = text;
    limit = PAGE_SIZE;
    clear.hidden = text === '';
    requestSearch();
    window.scrollTo({ top: 0 });
  }

  function showArtist(artist: string): void {
    if (route() !== 'search') location.hash = '#/';
    setQuery(artist);
  }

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
        <div class="about" data-about>
          <p>Unofficial, non-commercial fan tool. Not affiliated with TJ Media or Keumyoung (KY).</p>
          <p>Numbers come from community sources such as Namu Wiki (CC BY-NC-SA 2.0 KR) and may be wrong or out of date. Check on the machine or in the official TJ / KY app.</p>
          <p>Song titles, artist names and trademarks belong to their owners.</p>
          <p>Takedown or corrections: open an issue at github.com/HomerLee2016/sing-k-search/issues</p>
        </div>
      </div>`;
  }

  // Sheets close by the X, Escape (built in) or a tap on the dimmed backdrop.
  for (const sheet of [songSheet, settingsSheet]) {
    sheet.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target === sheet || target.closest('[data-close]')) sheet.close();
    });
  }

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

  input.addEventListener('input', () => {
    query = input.value;
    limit = PAGE_SIZE;
    clear.hidden = query === '';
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
  // Scrolling the list on a phone hides the keyboard so more rows fit.
  content.addEventListener('touchstart', () => {
    if (document.activeElement === input) input.blur();
  }, { passive: true });

  content.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const songEl = target.closest<HTMLElement>('[data-song]');
    const song = songEl ? fromPlace(songEl.dataset.song) : undefined;
    if (song && target.closest('[data-star]')) {
      toggleStar(song);
      render();
    } else if (song && target.closest('[data-open]')) {
      openSong(song);
    } else if (target.closest<HTMLElement>('[data-artist]')) {
      showArtist(target.closest<HTMLElement>('[data-artist]')?.dataset.artist ?? '');
    } else if (target.closest('[data-more]')) {
      limit += PAGE_SIZE;
      if (query.trim() === '') render();
      else requestSearch();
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
    limit = PAGE_SIZE;
    render();
    window.scrollTo({ top: 0 });
  });

  render();
  if (window.matchMedia('(pointer: fine)').matches) input.focus();
}
