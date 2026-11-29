// The artist modal: one artist's songs, with its own filter box, funnel, sort and pages.
// It stays open while you save several songs. Rows per page follow the modal's height.

import { filterSongs } from '../../core/filters';
import { buildIndex, search as searchSongs } from '../../core/search';
import { normalize } from '../../core/songlist';
import type { Song } from '../../core/songs';
import { empty } from '../components/empty';
import { filterButton, searchBox } from '../components/search-row';
import { closeOnBackdrop, sheetHead } from '../components/sheet';
import { handleRowClick, songList } from '../components/song-list';
import type { App } from '../context';
import { sheetRows } from '../fit';
import { escape } from '../html';
import { createPager } from '../pager';

export function createArtistSheet(app: App, sheet: HTMLDialogElement): { open(name: string): void } {
  const { prefs, songs } = app;
  const pager = createPager(() => sheetRows(sheet));
  let artist: { name: string; songs: Song[]; index: ReturnType<typeof buildIndex> } | undefined;
  let query = '';
  let onlyNumbered = false;

  function list(): string {
    const { name } = artist!;
    const all = query.trim() ? searchSongs(artist!.index, query) : artist!.songs;
    const items = filterSongs(all, { machine: prefs.machine, country: 'all', onlyNumbered });
    return songList(app, pager, {
      key: `${name}:${query}:${onlyNumbered}`,
      items,
      label: `${escape(name)} songs (${items.length})`,
      first: 'A–Z',
      flags: prefs.country === 'all',
      attr: 'data-sheet-results',
      empty: empty({ title: 'No song' }),
    });
  }

  function fill(): void {
    const { name } = artist!;
    sheet.innerHTML = `
      ${sheetHead(`<h2 id="artist-sheet-title">${escape(name)}</h2>`)}
      <div class="sheet-list">
        <div class="search-row">
          ${filterButton('data-sheet-filter', onlyNumbered)}
          ${searchBox({ attr: 'data-sheet-form', id: 'sq', label: `Search ${escape(name)} songs`, placeholder: 'Title, 초성 or number', value: query })}
        </div>
        <div data-sheet-body>${list()}</div>
      </div>`;
  }

  const redraw = () => {
    sheet.querySelector('[data-sheet-body]')!.innerHTML = list();
  };

  closeOnBackdrop(sheet);
  sheet.addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    query = event.target.value;
    pager.reset();
    redraw();
  });
  sheet.addEventListener('submit', (event) => {
    event.preventDefault();
    sheet.querySelector('input')?.blur();
  });
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (handleRowClick(app, target, () => (app.render(), redraw()))) return;
    if (target.closest('[data-sheet-filter]')) {
      onlyNumbered = !onlyNumbered;
      pager.reset();
      sheet.querySelector('[data-sheet-filter]')!.setAttribute('aria-pressed', String(onlyNumbered));
      redraw();
    } else if (pager.handle(target)) {
      redraw();
      pager.focus(sheet);
    }
  });

  return {
    open(name) {
      const own = songs.filter((song) => normalize(song.artist) === normalize(name));
      artist = { name, songs: own, index: buildIndex(own) };
      query = '';
      pager.reset();
      fill();
      sheet.showModal();
      fill(); // again, now that the modal has a height to fit rows to
    },
  };
}
