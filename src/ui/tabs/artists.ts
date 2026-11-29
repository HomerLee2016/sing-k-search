// The Artists tab: every artist once with a song count (only the songs the funnel and the country button keep),
// its search box in the header, and the shared sort switch. A tap opens that artist's songs in the artist modal.

import { artistGroups, byArtistName, byArtistSongs, type ArtistGroup } from '../../core/browse';
import { filterSongs } from '../../core/filters';
import type { SortOption } from '../../core/paging';
import { normalize } from '../../core/songlist';
import { empty } from '../components/empty';
import { rowFlag } from '../components/row-flag';
import { mountQueryBox, type FilterSet } from '../components/filter-set';
import type { App } from '../context';
import { escape } from '../html';
import { createPager } from '../pager';
import type { SearchClient } from '../search-client';
import type { Tab } from './tab';

const ARTIST_SORTS: SortOption<ArtistGroup>[] = [
  { id: 'name', label: 'A–Z', compare: byArtistName },
  { id: 'count', label: 'Songs', compare: byArtistSongs },
];

export const ARTISTS_SET: FilterSet = { route: 'artists', name: 'artist', id: 'aq', label: 'Search artists', placeholder: 'Search artists' };

export function createArtistsTab(app: App, content: HTMLElement, searcher: SearchClient): Tab {
  const { prefs, songs } = app;
  const pager = createPager(app.rowsPerPage);
  let artistQuery = '';
  // Artists are found by the same search engine as songs (initials, sound-alike spellings, readings, aliases), asked
  // for one entry per artist. The answer is the set of matching artist names; it arrives a moment after typing.
  const entries = artistGroups(songs);
  let matching: Set<string> | undefined; // undefined: no query
  let asked = 0;
  const redraw = () => {
    const listEl = content.querySelector('[data-artist-list]');
    if (listEl) listEl.innerHTML = artistList();
  };
  // Typing redraws only the list.
  mountQueryBox(app, ARTISTS_SET, (text) => {
    artistQuery = text;
    const mine = (asked += 1);
    if (text.trim() === '') {
      matching = undefined;
      redraw();
      return;
    }
    void searcher.search(text, entries.length, 'artists').then((answer) => {
      if (mine !== asked) return; // a newer question was asked meanwhile
      matching = new Set(answer.positions.map((at) => normalize(entries[at].artist)));
      pager.reset();
      redraw();
    });
  });
  // One list of artists per country and funnel choice, made the first time it is needed.
  const made = new Map<string, ArtistGroup[]>();
  const allArtists = (): ArtistGroup[] => {
    const { onlyNumbered } = app.state;
    // With the funnel on, only songs with a number on this machine count, so the key holds the machine too.
    const key = `${prefs.country}:${onlyNumbered ? prefs.machine : ''}`;
    let groups = made.get(key);
    if (!groups) made.set(key, (groups = artistGroups(filterSongs(songs, { machine: prefs.machine, country: prefs.country, onlyNumbered }))));
    return groups;
  };

  function artistList(): string {
    const groups = matching ? allArtists().filter((group) => matching!.has(normalize(group.artist))) : allArtists();
    const page = pager.show(`artists:${app.state.onlyNumbered}:${prefs.country}:${artistQuery}`, groups, ARTIST_SORTS);
    if (groups.length === 0) return empty({ attr: 'data-no-artists', title: 'No artist', text: 'Try fewer letters, or 초성 like ㅇㅇㅇ.' });
    return `<ul class="list" data-artists aria-label="Artists (${groups.length})">${page.items
      .map(
        (group) => `<li class="row"><button type="button" class="row-open" data-artist="${escape(group.artist)}" aria-label="${escape(group.artist)}, ${group.count} ${group.count === 1 ? 'song' : 'songs'}">
          <span class="row-main"><span class="row-title">${prefs.country === 'all' ? rowFlag(group.country) : ''}${escape(group.artist)}</span></span><span class="count big">${group.count}</span></button></li>`,
      )
      .join('')}</ul>${pager.bar(page)}`;
  }

  return {
    pager,
    view() {
      const list = artistList(); // first: it tells the pager which sorts exist
      return `${pager.tools()}<div data-artist-list>${list}</div>`;
    },
    click(target) {
      const artist = target.closest<HTMLElement>('[data-artist]');
      if (!artist) return false;
      app.openArtist(artist.dataset.artist ?? '');
      return true;
    },
  };
}
