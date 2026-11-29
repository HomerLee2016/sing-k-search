// The filters every song list shares: the country button and the funnel ("only songs with a number on this machine").
// One place, so Search, Artists and the artist modal always filter the same way.

import { withNumber } from './browse';
import { onlyCountry, type CountryChoice } from './countries';
import { buildIndex, search } from './search';
import type { Machine, Song } from './songs';

export interface SongFilter {
  machine: Machine;
  /** The country button. `all` keeps every song. */
  country: CountryChoice;
  /** The funnel: leave out songs without a number on `machine`. */
  onlyNumbered: boolean;
}

/** True when the filter leaves anything out. */
export function isFiltering(filter: SongFilter): boolean {
  return filter.onlyNumbered || filter.country !== 'all';
}

/** The songs the filter keeps, in the same order. With nothing to filter, `songs` itself. */
export function filterSongs(songs: Song[], filter: SongFilter): Song[] {
  if (!isFiltering(filter)) return songs;
  const inCountry = onlyCountry(songs, filter.country);
  return filter.onlyNumbered ? withNumber(inCountry, filter.machine) : inCountry;
}

/** `filterSongs` that remembers its last answer, so a redraw of the same list does not filter (and then sort) again. */
export function rememberedFilter(): (songs: Song[], filter: SongFilter) => Song[] {
  let last: { from: Song[]; key: string; out: Song[] } | undefined;
  return (songs, filter) => {
    if (!isFiltering(filter)) return songs;
    const key = `${filter.machine}|${filter.country}|${filter.onlyNumbered}`;
    if (last && last.from === songs && last.key === key) return last.out;
    last = { from: songs, key, out: filterSongs(songs, filter) };
    return last.out;
  };
}

/** The filter, then the words typed in a tab's search box: for short lists (Saved, Recent) that keep their own order. */
export function narrowSongs(songs: Song[], filter: SongFilter, text: string): Song[] {
  const kept = filterSongs(songs, filter);
  if (!text.trim()) return kept;
  const found = new Set(search(buildIndex(kept), text));
  return kept.filter((song) => found.has(song));
}
