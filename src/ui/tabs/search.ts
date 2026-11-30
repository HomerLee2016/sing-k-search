// The Search tab: the search box in the header (with the funnel, a spinner, clear and the country flag),
// recent searches, and every song or the best matches, one page at a time.
// The talking to the search worker is in src/core/search-session.ts; this file draws and wires it.

import { isFiltering, rememberedFilter, type SongFilter } from '../../core/filters';
import { addRecent } from '../../core/prefs';
import { createSearchSession } from '../../core/search-session';
import { listSongs } from '../../core/songlist';
import type { Song } from '../../core/songs';
import { empty } from '../components/empty';
import { mountQueryBox, type FilterSet } from '../components/filter-set';
import { songList } from '../components/song-list';
import type { App } from '../context';
import { escape } from '../html';
import { icon } from '../icons';
import { createPager } from '../pager';
import type { SearchClient } from '../search-client';
import type { Tab } from './tab';

/** A search that takes longer than this shows a spinner in the search box (the list stays as it was). */
export const BUSY_AFTER_MS = 300;

/** The Search tab's header row (the funnel and the country button come with every tab's row). */
export const SEARCH_SET: FilterSet = {
  route: 'search',
  name: 'search',
  id: 'q',
  label: 'Search songs',
  placeholder: 'Title, artist, 초성 or number',
  inside: '<span class="busy" data-busy role="status" aria-label="Searching" hidden><span class="spinner"></span></span>',
};

const NO_MATCH = empty({ attr: 'data-no-results', title: 'No match', text: 'Try fewer letters, or 초성 like ㄱㅊ.' });

export interface SearchTab extends Tab {
  /** The text in the box. */
  query(): string;
  /** Put text in the box and search it. */
  setQuery(text: string): void;
  /** Ask again for the current text (the country or the page changed). */
  refresh(): void;
  /** The query the list on screen answers; lets tests wait for the search. */
  answered(): string;
  /** Remember the text as a recent search (a song was opened from it). */
  remember(): void;
}

export function createSearchTab(app: App, searcher: SearchClient, content: HTMLElement): SearchTab {
  const { root, prefs, songs, list } = app;
  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const busy = $<HTMLElement>('[data-busy]');
  const pager = createPager(app.rowsPerPage);
  let query = '';
  /** Set by the first key, clear or chip. Recent-search chips show only before that, so clearing the box leaves nothing behind. */
  let touched = false;

  /** The funnel and the country button. Remembered, so a redraw does not filter (and sort) again. */
  const filter = (): SongFilter => ({ machine: prefs.machine, country: prefs.country, onlyNumbered: false });
  const remembered = rememberedFilter();
  const matching = (found: Song[]) => remembered(found, filter());

  /** The best-match order needs only the songs up to the page reached. A sort or the filter needs every match. */
  const everything = () => isFiltering(filter()) || !['', 'first'].includes(pager.sort());
  const wantLimit = () => (everything() ? Infinity : Math.max(pager.want(), app.rowsPerPage()));
  // The last answer stays on screen until the next one arrives. It holds the best songs asked for so far
  // (as many as the pages reached), or every match when a sort or filter needs them all.
  const session = createSearchSession({
    items: songs,
    search: (text, limit) => searcher.search(text, limit),
    busy: (on) => (busy.hidden = !on),
    changed: () => app.render(),
    busyAfterMs: BUSY_AFTER_MS,
  });
  /** One question to the worker at a time. If more keys are typed meanwhile, only the newest is asked next. */
  const request = () => session.request(query, wantLimit());

  function notices(): string {
    const notice = list.notice ? `<p class="notice" data-notice>${escape(list.notice)}</p>` : '';
    const errors = list.errors.length
      ? `<p class="notice error" data-data-errors>Song list has ${list.errors.length} problem(s): ${escape(list.errors.slice(0, 3).join(' '))}</p>`
      : '';
    return notice + errors;
  }


  function allSongs(): string {
    const label = `All songs (${songs.length})`;
    const key = `search:${prefs.country}:`;
    if (everything()) return songList(app, pager, { key, items: matching(songs), label, first: 'A–Z' });
    return songList(app, pager, { key, items: listSongs(songs, wantLimit()).songs, label, first: 'A–Z', total: songs.length });
  }

  function view(): string | undefined {
    if (query.trim() === '') {
      const recent = prefs.recent.length && !touched
        ? `<div class="chips" aria-label="Recent searches">${prefs.recent.map((text) => `<button type="button" class="chip" data-recent="${escape(text)}">${escape(text)}</button>`).join('')}<button type="button" class="icon-button chip-clear" data-clear-recent aria-label="Clear recent searches">${icon('close')}</button></div>`
        : '';
      return notices() + recent + allSongs();
    }
    if (!session.ready(query, wantLimit())) {
      // The page asked for songs the last answer does not hold (the next page, or a sort): ask, and keep the list as it is meanwhile.
      if (session.idle()) request();
      return undefined;
    }
    // While the next answer is on its way, the last one stays on screen.
    const shown = session.shown();
    if (!shown) return allSongs();
    if (shown.total === 0) return NO_MATCH;
    const found = matching(shown.items);
    const count = everything() ? found.length : shown.total;
    if (count === 0) return NO_MATCH;
    return songList(app, pager, { key: `search:${prefs.country}:${shown.query}`, items: found, label: `${count} ${count === 1 ? 'song' : 'songs'}`, first: 'Best', total: count });
  }

  const box = mountQueryBox(app, SEARCH_SET, (text) => {
    touched = true;
    query = text;
    pager.reset();
    request();
  });

  function setQuery(text: string): void {
    box.set(text);
    touched = true;
    query = text;
    pager.reset();
    request();
    window.scrollTo({ top: 0 });
  }

  // Scrolling the list on a phone hides the keyboard so more rows fit.
  content.addEventListener('touchstart', () => {
    if (document.activeElement === box.input) box.input.blur();
  }, { passive: true });

  return {
    pager,
    view,
    query: () => query,
    setQuery,
    refresh: request,
    answered: () => (query.trim() === '' ? query : (session.shown()?.query ?? '')),
    remember() {
      if (query.trim()) prefs.recent = addRecent(prefs.recent, query);
    },
    click(target) {
      if (target.closest('[data-clear-recent]')) {
        prefs.recent = [];
        app.persist();
        app.render();
        return true;
      }
      const recent = target.closest<HTMLElement>('[data-recent]');
      if (!recent) return false;
      setQuery(recent.dataset.recent ?? '');
      return true;
    },
  };
}

