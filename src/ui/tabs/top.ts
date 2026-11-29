// The Top tab: the songs you open most on this phone, ranked.

import { topSongs } from '../../core/browse';
import { empty } from '../components/empty';
import { songList } from '../components/song-list';
import type { App } from '../context';
import { createPager } from '../pager';
import type { Tab } from './tab';

export function createTopTab(app: App): Tab {
  const pager = createPager(app.rowsPerPage);
  return {
    pager,
    view() {
      const items = topSongs(app.songs, app.prefs.opens);
      if (items.length === 0) return empty({ attr: 'data-top-empty', icon: 'trophy', title: 'No top songs yet', text: 'Songs you open most rank here.' });
      return songList(app, pager, { key: 'top', items, label: `Top songs (${items.length})`, first: 'Top', ranked: true, flags: true });
    },
  };
}
