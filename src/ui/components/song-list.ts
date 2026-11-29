// Song rows and a page of them: the same row on every tab and in the artist modal.
// Title and artist on the left, the selected machine's number on the right, the star at the end.

import { bySongArtist, bySongNumber } from '../../core/browse';
import { choiceOf, COUNTRY_NAME, type CountryChoice } from '../../core/countries';
import type { SortOption } from '../../core/paging';
import { compareSongs } from '../../core/songlist';
import { MACHINE_LABEL, type Machine, type Song } from '../../core/songs';
import type { App } from '../context';
import { flag } from '../flags';
import { escape } from '../html';
import { icon } from '../icons';
import type { Pager } from '../pager';

/** How song lists can be ordered. `first` is the list's own order (best match, saved order, most opened, A–Z). */
export const songSorts = (machine: Machine, first: string): SortOption<Song>[] => [
  { id: 'first', label: first },
  { id: 'title', label: 'Title', compare: compareSongs },
  { id: 'artist', label: 'Artist', compare: bySongArtist },
  { id: 'number', label: 'No.', compare: bySongNumber(machine) },
];

function codeCell(song: Song, machine: Machine): string {
  const code = song[machine];
  return code ? `<span class="code">${code}</span>` : `<span class="code none" title="No ${MACHINE_LABEL[machine]} number">—</span>`;
}

/** A small flag before the artist, for a known country other than Korea. */
function songFlag(song: Song): string {
  return song.country && song.country !== 'KR' ? `<span class="row-flag" role="img" aria-label="${COUNTRY_NAME[choiceOf(song.country) as CountryChoice]}">${flag(song.country)}</span>` : '';
}

/** One row. `rank` is drawn on the left for a ranked list (Top). `flags` is false while the list is already one country. */
export function songRow(app: App, song: Song, flags: boolean, rank = 0): string {
  const machine = app.prefs.machine;
  const saved = app.prefs.saved.includes(song.id);
  const name = escape(song.title);
  const ranked = rank > 0;
  const rankCell = ranked ? `<span class="rank" aria-hidden="true">${rank}</span>` : '';
  return `<li class="row" data-song="${app.placeOf(song)}">
      <button type="button" class="row-open" data-open aria-label="${ranked ? `${rank}. ` : ''}${name} by ${escape(song.artist)}, ${MACHINE_LABEL[machine]} ${song[machine] || 'no number'}">
        ${rankCell}<span class="row-main"><span class="row-title">${name}</span><span class="row-sub">${flags ? songFlag(song) : ''}${escape(song.artist)}</span></span>
        ${codeCell(song, machine)}
      </button>
      <button type="button" class="icon-button star" data-star aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${name}">${icon('star')}</button>
    </li>`;
}

export interface SongListOptions {
  /** Names the list, so a new query, tab, sort or machine starts at page 1. The machine is added here. */
  key: string;
  items: Song[];
  /** For screen readers: what the list is and how long. */
  label: string;
  /** The label of the list's own order on the sort switch. */
  first: string;
  ranked?: boolean;
  /** For a list loaded only as far as the reader has gone (the best matches in order). */
  total?: number;
  /** Markup at the end of the sort row (the Saved menu). */
  after?: string;
  flags: boolean;
  /** Attribute on the <ul> (tests find lists by it). */
  attr?: string;
  /** Drawn instead of an empty <ul>. */
  empty?: string;
}

/** The sort switch, one page of rows, and the pager. */
export function songList(app: App, pager: Pager, options: SongListOptions): string {
  const { key, items, label, first, ranked = false, total = items.length, after = '', flags, attr = 'data-results' } = options;
  const page = pager.show(`${key}:${app.prefs.machine}`, items, songSorts(app.prefs.machine, first), total);
  const rank = new Map(items.map((song, i) => [song, i + 1]));
  const rows = page.items.map((song) => songRow(app, song, flags, ranked ? rank.get(song) : 0)).join('');
  const body = options.empty !== undefined && items.length === 0 ? options.empty : `<ul class="list" ${attr} aria-label="${label}">${rows}</ul>`;
  return `${pager.tools(after)}${body}${pager.bar(page)}`;
}

/** A tap on a row's star or the row itself. True when it was one; `redraw` runs after a star. */
export function handleRowClick(app: App, target: Element, redraw: () => void): boolean {
  const songEl = target.closest<HTMLElement>('[data-song]');
  const song = songEl ? app.fromPlace(songEl.dataset.song) : undefined;
  if (!song) return false;
  if (target.closest('[data-star]')) {
    app.toggleStar(song);
    redraw();
    return true;
  }
  if (target.closest('[data-open]')) {
    app.openSong(song);
    return true;
  }
  return false;
}
