// The filters every song list shares: the country button and the funnel ("only songs with a number on this machine").
// One place, so Search, Artists and the artist modal always filter the same way.

import { withNumber, type ArtistGroup } from './browse';
import { choiceOf, onlyCountry, type CountryChoice } from './countries';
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

/** The artists the country button keeps: an artist sits under their own country (a song with two artists shows under both, so the
 * artist list must not put one artist under the other's country). `all` keeps everyone, including artists with no country. */
export function artistsInCountry(groups: ArtistGroup[], choice: CountryChoice): ArtistGroup[] {
  return choice === 'all' ? groups : groups.filter((group) => choiceOf(group.country) === choice);
}
