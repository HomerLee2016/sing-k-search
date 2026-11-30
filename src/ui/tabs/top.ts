// The Recent tab (route id `top`, so old links and saved sort choices keep working): the songs opened on this
// phone, last opened first, with the same filter set as every tab.

import { recentSongs } from '../../core/browse';
import { filterSongs } from '../../core/filters';
import { empty } from '../components/empty';
import { mountQueryBox, type FilterSet } from '../components/filter-set';
import { songList } from '../components/song-list';
import type { App } from '../context';
import { createPager } from '../pager';
import type { SearchClient } from '../search-client';
import { createSubsetSearch } from '../subset-search';
import type { Tab } from './tab';

export const TOP_SET: FilterSet = { route: 'top', name: 'recent', id: 'rq', label: 'Search recent songs', placeholder: 'Search recent' };

export function createTopTab(app: App, searcher: SearchClient): Tab {
  const pager = createPager(app.rowsPerPage);
  const subset = createSubsetSearch(app, searcher);
  let query = '';
  mountQueryBox(app, TOP_SET, (text) => {
    query = text;
    pager.reset();
    subset.ask(text);
  });
  return {
    pager,
    view() {
      const all = recentSongs(app.songs, app.prefs.opens, app.prefs.viewed);
      if (all.length === 0) return empty({ attr: 'data-top-empty', icon: 'history', title: 'No recent songs yet', text: 'Songs you open show up here.' });
      const { prefs } = app;
      const items = subset.narrow(filterSongs(all, { machine: prefs.machine, country: prefs.country, onlyNumbered: false }));
      if (items.length === 0) return empty({ attr: 'data-top-no-match', title: 'No match', text: 'Nothing here matches.' });
      return songList(app, pager, { key: `top:${prefs.country}:${query}`, items, label: `Recent songs (${items.length})`, first: 'Recent' });
    },
  };
}
