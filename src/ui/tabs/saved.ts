// The Saved tab: the starred songs in the order they were saved, and the menu with Export and Import.

import { empty } from '../components/empty';
import { songList } from '../components/song-list';
import type { App } from '../context';
import { createPager } from '../pager';
import { savedMenuHtml } from '../components/saved-menu';
import type { Tab } from './tab';

/** `transfer` handles taps on the menu (src/ui/sheets/transfer.ts). */
export function createSavedTab(app: App, transfer: { handle(target: Element): boolean }): Tab {
  const pager = createPager(app.rowsPerPage);
  return {
    pager,
    view() {
      const items = app.savedSongs();
      if (items.length === 0) {
        // Import must work with nothing saved, so the menu gets a row of its own here.
        return `<div class="sorts-row menu-only">${savedMenuHtml()}</div>${empty({ attr: 'data-saved-empty', icon: 'star', title: 'Nothing saved', text: 'Tap ☆ on a song to keep it here.' })}`;
      }
      return songList(app, pager, { key: 'saved', items, label: `Saved songs (${items.length})`, first: 'Saved', after: savedMenuHtml(), flags: true });
    },
    click: (target) => transfer.handle(target),
  };
}
