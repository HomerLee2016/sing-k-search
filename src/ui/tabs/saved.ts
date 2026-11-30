// The Saved tab: the starred songs in the order they were saved, the same filter set as every tab (so a song is
// easy to find and remove), and the menu with Export and Import.

import { filterSongs } from '../../core/filters';
import { empty } from '../components/empty';
import { mountQueryBox, type FilterSet } from '../components/filter-set';
import { savedMenuHtml } from '../components/saved-menu';
import { songList } from '../components/song-list';
import type { App } from '../context';
import { createPager } from '../pager';
import type { SearchClient } from '../search-client';
import { createSubsetSearch } from '../subset-search';
import type { Tab } from './tab';

export const SAVED_SET: FilterSet = { route: 'saved', name: 'saved', id: 'svq', label: 'Search saved songs', placeholder: 'Search saved' };

/** `transfer` handles taps on the menu (src/ui/sheets/transfer.ts). */
export function createSavedTab(app: App, transfer: { handle(target: Element): boolean }, searcher: SearchClient): Tab {
  const pager = createPager(app.rowsPerPage);
  const subset = createSubsetSearch(app, searcher);
  let query = '';
  mountQueryBox(app, SAVED_SET, (text) => {
    query = text;
    pager.reset();
    subset.ask(text);
  });
  // Import must work with nothing to list, so the menu gets a row of its own then.
  const menuRow = `<div class="sorts-row menu-only">${savedMenuHtml()}</div>`;
  return {
    pager,
    view() {
      const all = app.savedSongs();
      if (all.length === 0) return menuRow + empty({ attr: 'data-saved-empty', icon: 'star', title: 'Nothing saved', text: 'Tap ☆ on a song to keep it here.' });
      const { prefs } = app;
      const items = subset.narrow(filterSongs(all, { machine: prefs.machine, country: prefs.country, onlyNumbered: false }));
      if (items.length === 0) return menuRow + empty({ attr: 'data-saved-no-match', title: 'No match', text: 'Nothing saved matches.' });
      return songList(app, pager, {
        key: `saved:${prefs.country}:${query}`,
        items,
        label: `Saved songs (${items.length})`,
        first: 'Saved',
        after: savedMenuHtml(),
      });
    },
    click: (target) => transfer.handle(target),
  };
}
