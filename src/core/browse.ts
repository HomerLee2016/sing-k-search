// Other ways to find a song than typing: group by artist, and rank by what you open most.

import { compareSongs, normalize } from './search';
import type { Song } from './songs';

/** How many songs the Top tab shows. */
export const TOP_SIZE = 20;

export interface ArtistGroup {
  artist: string;
  count: number;
}

const collator = new Intl.Collator(['ko', 'en'], { sensitivity: 'base', numeric: true });

/** Every artist once, A-Z (Hangul first), with how many songs they have. */
export function artistGroups(songs: Song[]): ArtistGroup[] {
  const groups = new Map<string, ArtistGroup>();
  for (const song of songs) {
    const key = normalize(song.artist);
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { artist: song.artist, count: 1 });
  }
  return [...groups.values()].sort((a, b) => collator.compare(a.artist, b.artist));
}

/** Songs opened at least once, most opened first (ties A-Z), at most `size`. */
export function topSongs(songs: Song[], opens: Record<string, number>, size = TOP_SIZE): Song[] {
  return songs
    .filter((song) => (opens[song.id] ?? 0) > 0)
    .sort((a, b) => opens[b.id] - opens[a.id] || compareSongs(a, b))
    .slice(0, size);
}
