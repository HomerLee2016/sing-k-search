// The artist modal: one artist's songs, with its own filter box, funnel, sort and pages.
// It stays open while you save several songs. Rows per page follow the modal's height.

import { filterSongs } from '../../core/filters';
import { buildIndex, search as searchSongs } from '../../core/search';
import type { Song } from '../../core/songs';
import { empty } from '../components/empty';
import { filterIcon, searchBox } from '../components/search-row';
import { closeOnBackdrop, sheetHead } from '../components/sheet';
import { handleRowClick, songList } from '../components/song-list';
import type { App } from '../context';
import { sheetRows } from '../fit';
import { escape } from '../html';
import { createPager } from '../pager';

export function createArtistSheet(app: App, sheet: HTMLDialogElement): { open(id: string): void } {
  const { prefs, songs } = app;
  const pager = createPager(() => sheetRows(sheet));
  let artist: { name: string; songs: Song[]; index: ReturnType<typeof buildIndex> } | undefined;
  let query = '';

  function list(): string {
    const { name } = artist!;
    const all = query.trim() ? searchSongs(artist!.index, query) : artist!.songs;
    const items = filterSongs(all, { machine: prefs.machine, country: 'all', onlyNumbered: false });
    return songList(app, pager, {
      key: `${name}:${query}`,
      items,
      label: `${escape(name)} songs (${items.length})`,
      first: 'A–Z',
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
          ${filterIcon('data-sheet-filter')}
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
    if (pager.handle(target)) {
      redraw();
      pager.focus(sheet);
    }
  });

  return {
    open(id) {
      const own = songs.filter((song) => song.artists.some((credit) => credit.id === id));
      const name = own[0]?.artists.find((credit) => credit.id === id)?.name ?? '';
      artist = { name, songs: own, index: buildIndex(own) };
      query = '';
      pager.reset();
      fill();
      if (!sheet.open) sheet.showModal();
      fill(); // again, now that the modal has a height to fit rows to
    },
  };
}
