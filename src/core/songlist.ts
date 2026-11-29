// The parts of search that need no search keys: normalizing text, the A-Z order, and listing the first songs.
// Kept apart so the page can show the first list without loading the rest of the search code.

import type { Song } from './songs';

const PLAIN = /^[\u0000-\u007f\uac00-\ud7a3]*$/;
const NOT_LETTER_OR_DIGIT = /[^a-z0-9\uac00-\ud7a3]/g;

/** Lowercase, full-width to normal, and drop spaces and punctuation.
 * Hangul letters typed alone (ㄱ-ㅣ) are kept as they are: NFKC would turn them into a different code. */
export function normalize(text: string): string {
  // Fast path for the usual song title: plain letters, digits, spaces, punctuation and Hangul syllables.
  if (PLAIN.test(text)) return text.toLowerCase().replace(NOT_LETTER_OR_DIGIT, '');
  return text
    .replace(/[^\u3131-\u318e]+/g, (part) => part.normalize('NFKC'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export interface SearchResult {
  /** The best `limit` songs, best first. */
  songs: Song[];
  /** Where each of those songs sits in the song list. Lets another thread (the search worker) answer with numbers only. */
  positions: number[];
  /** How many songs match in all. */
  total: number;
}

const collator = new Intl.Collator(['ko', 'en'], { sensitivity: 'base', numeric: true });

export function compareSongs(a: Song, b: Song): number {
  return collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist);
}

/** The `limit` smallest items by `compare`, sorted. Cheaper than sorting everything when `limit` is small. */
export function smallest<T>(items: T[], limit: number, compare: (a: T, b: T) => number): T[] {
  if (limit * 4 >= items.length) return items.slice().sort(compare).slice(0, limit);
  const top: T[] = [];
  for (const item of items) {
    if (top.length === limit && compare(item, top[limit - 1]) >= 0) continue;
    if (top.length === limit) top.pop();
    let at = top.length;
    while (at > 0 && compare(item, top[at - 1]) < 0) at -= 1;
    top.splice(at, 0, item);
  }
  return top;
}

/** The first `limit` songs A-Z. Needs no search keys, so it is ready as soon as the list is. */
export function listSongs(songs: Song[], limit: number): SearchResult {
  const places = smallest(
    songs.map((_, at) => at),
    limit,
    (a, b) => compareSongs(songs[a], songs[b]),
  );
  return { songs: places.map((at) => songs[at]), positions: places, total: songs.length };
}

