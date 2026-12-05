// Other ways to find a song than typing: group by artist, and list the songs opened last.

import { compareSongs } from './songlist';
import type { Machine, Song } from './songs';

/** How many songs the Top tab shows. */
export const TOP_SIZE = 20;

export interface ArtistGroup {
  /** The artist's id (see artists.ts). */
  id: string;
  artist: string;
  /** How many of the given songs the artist is on (a song with two artists counts for both). */
  count: number;
  /** The artist's country code, else the country of one of their songs they are the only artist of, else empty. */
  country: string;
}

const collator = new Intl.Collator(['ko', 'en'], { sensitivity: 'base', numeric: true });

/** Every artist once, A-Z (Hangul first), with how many songs they have. A song with several artists counts for each of them. */
export function artistGroups(songs: Song[]): ArtistGroup[] {
  const groups = new Map<string, ArtistGroup>();
  for (const song of songs) {
    for (const artist of song.artists) {
      const alone = song.artists.length === 1 ? song.country : '';
      const group = groups.get(artist.id);
      if (group) {
        group.count += 1;
        group.country ||= alone;
      } else groups.set(artist.id, { id: artist.id, artist: artist.name, count: 1, country: artist.country || alone });
    }
  }
  return [...groups.values()].sort((a, b) => collator.compare(a.artist, b.artist));
}

/** Songs opened on this phone, last opened first, at most `size`. Songs opened before the last-opened list existed
 * (only a count was kept) follow, most opened first, then A-Z. */
export function recentSongs(songs: Song[], opens: Record<string, number>, viewed: string[], size = TOP_SIZE): Song[] {
  const at = new Map(viewed.map((id, i) => [id, i]));
  // Equal places happen only for songs not in `viewed`, and those were kept for having an open count.
  return songs
    .filter((song) => at.has(song.id) || (opens[song.id] ?? 0) > 0)
    .sort((a, b) => (at.get(a.id) ?? Infinity) - (at.get(b.id) ?? Infinity) || opens[b.id] - opens[a.id] || compareSongs(a, b))
    .slice(0, size);
}

/** One entry per artist for the search engine: a song-shaped record whose artist is the name and nothing else, in the order
 * of `groups`. The Artists tab searches these with the same engine as songs (src/core/search.ts), so the artist box finds
 * what the song box finds: Hangul half-typed, 초성, romanized and sound-alike spellings, first letters, kana and Chinese
 * readings, aliases and members, and one wrong letter. A hit's place is its place in `groups`. */
export function artistEntries(groups: ArtistGroup[]): Song[] {
  return groups.map((group) => ({ id: group.id, title: '', artists: [], artist: group.artist, tj: '', ky: '', aliases: [], country: '' }));
}

// Sort orders for lists, as comparators for `SortOption` (see paging.ts).

/** Artists A-Z, Hangul first. */
export const byArtistName = (a: ArtistGroup, b: ArtistGroup): number => collator.compare(a.artist, b.artist);

/** Artists with the most songs first, ties A-Z. */
export const byArtistSongs = (a: ArtistGroup, b: ArtistGroup): number => b.count - a.count || byArtistName(a, b);

/** Songs by artist, then title. */
export const bySongArtist = (a: Song, b: Song): number => collator.compare(a.artist, b.artist) || compareSongs(a, b);

/** Songs by the machine's number, lowest first. Songs without a number go last. */
export function bySongNumber(machine: Machine): (a: Song, b: Song) => number {
  const code = (song: Song) => Number(song[machine]) || Number.MAX_SAFE_INTEGER;
  return (a, b) => code(a) - code(b) || compareSongs(a, b);
}

/** Songs that have a number on `machine`. Unknown numbers are empty in the CSV, so they are left out. */
export function withNumber(songs: Song[], machine: Machine): Song[] {
  return songs.filter((song) => song[machine] !== '');
}
