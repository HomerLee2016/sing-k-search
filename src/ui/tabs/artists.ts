// The Artists tab: every artist once with a song count, its own search box and the country flag on top,
// and the shared sort switch. A tap opens that artist's songs in the artist modal.

import { artistGroups, byArtistName, byArtistSongs, filterArtists, type ArtistGroup } from '../../core/browse';
import { onlyCountry, type CountryChoice } from '../../core/countries';
import type { SortOption } from '../../core/paging';
import { countryButton } from '../components/country';
import { empty } from '../components/empty';
import { LEAD, searchBox } from '../components/search-row';
import type { App } from '../context';
import { escape } from '../html';
import { createPager } from '../pager';
import type { Tab } from './tab';

const ARTIST_SORTS: SortOption<ArtistGroup>[] = [
  { id: 'name', label: 'A–Z', compare: byArtistName },
  { id: 'count', label: 'Songs', compare: byArtistSongs },
];

export function createArtistsTab(app: App, content: HTMLElement): Tab {
  const { prefs, songs } = app;
  const pager = createPager(app.rowsPerPage);
  let artistQuery = '';
  // One list of artists per country choice, made the first time it is needed.
  const byCountry = new Map<CountryChoice, ArtistGroup[]>();
  const allArtists = (): ArtistGroup[] => {
    let groups = byCountry.get(prefs.country);
    if (!groups) byCountry.set(prefs.country, (groups = artistGroups(onlyCountry(songs, prefs.country))));
    return groups;
  };

  function artistList(): string {
    const groups = filterArtists(allArtists(), artistQuery, app.aliases);
    const page = pager.show(`artists:${prefs.country}:${artistQuery}`, groups, ARTIST_SORTS);
    if (groups.length === 0) return empty({ attr: 'data-no-artists', title: 'No artist', text: 'Try fewer letters, or 초성 like ㅇㅇㅇ.' });
    return `<ul class="list" data-artists aria-label="Artists (${groups.length})">${page.items
      .map(
        (group) => `<li class="row"><button type="button" class="row-open" data-artist="${escape(group.artist)}" aria-label="${escape(group.artist)}, ${group.count} ${group.count === 1 ? 'song' : 'songs'}">
          <span class="row-main"><span class="row-title">${escape(group.artist)}</span></span><span class="count big">${group.count}</span></button></li>`,
      )
      .join('')}</ul>${pager.bar(page)}`;
  }

  return {
    pager,
    view() {
      const list = artistList();
      // Same structure as the Search tab: a search row, then the sort row. The lead column keeps the box and the sort switch on one edge.
      return `<div class="search-row artist-search">${LEAD}
      ${searchBox({ attr: 'data-artist-form', id: 'aq', label: 'Search artists', placeholder: 'Search artists', value: artistQuery })}
      ${countryButton(prefs.country)}
    </div>
    ${pager.tools()}
    <div data-artist-list>${list}</div>`;
    },
    click(target) {
      const artist = target.closest<HTMLElement>('[data-artist]');
      if (!artist) return false;
      app.openArtist(artist.dataset.artist ?? '');
      return true;
    },
    // Typing redraws only the list, so the box keeps focus.
    input(target) {
      const box = target.closest<HTMLInputElement>('#aq');
      if (!box) return;
      artistQuery = box.value;
      content.querySelector('[data-artist-list]')!.innerHTML = artistList();
    },
  };
}
