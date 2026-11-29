// Other ways to find a song than typing: group by artist, and rank by what you open most.

import { expandQuery, type Aliases } from './aliases';
import { isChosungOnly, romanize, toChosung, toJamo } from './hangul';
import { compareSongs, normalize } from './songlist';
import type { Machine, Song } from './songs';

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

function matchesQuery(group: ArtistGroup, words: string[]): boolean {
  const text = normalize(group.artist);
  const jamo = toJamo(text);
  const chosung = toChosung(text);
  const roman = romanize(text);
  return words.every(
    (word) => text.includes(word) || (isChosungOnly(word) ? chosung.includes(word) : jamo.includes(toJamo(word))) || roman.includes(word),
  );
}

const wordsOf = (query: string): string[] => query.split(/\s+/).map(normalize).filter(Boolean);

/** Artists matching every word of the query: Hangul (even half-typed), 초성, or romanized. Empty query keeps all.
 * A query that is an artist alias (B2ST) also finds the artist's other names (비스트) and members (see aliases.ts). */
export function filterArtists(groups: ArtistGroup[], query: string, aliases?: Aliases): ArtistGroup[] {
  const words = wordsOf(query);
  if (words.length === 0) return groups;
  const more = expandQuery(aliases, query);
  const wanted = [words, ...[...(more?.names ?? []), ...(more?.related ?? [])].map(wordsOf)];
  return groups.filter((group) => wanted.some((alternative) => matchesQuery(group, alternative)));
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
