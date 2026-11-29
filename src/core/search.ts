// Forgiving song search. One query can be any of:
//  - Hangul, even half-typed (봄나 finds 봄날), or initial consonants only (ㅂㄴ finds 봄날)
//  - English or romanized Korean (bomnal, spring day), case and spaces ignored
//  - a song number (TJ or KY), to check what a number is
// Several words must all match (아이유 좋은날).

import { isChosungOnly, romanize, toChosung, toJamo } from './hangul';
import { MACHINES, type Song } from './songs';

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

interface Keys {
  song: Song;
  /** Place of the song in the list. */
  at: number;
  /** Normalized title, artist and aliases. */
  text: string[];
  jamo: string[];
  chosung: string[];
  roman: string[];
}

/** Search keys are made a few songs at a time (see `extendIndex`), so a big list never freezes the page. */
export interface SearchIndex {
  songs: Song[];
  /** Keys of `songs[0 .. keys.length - 1]`. */
  keys: Keys[];
  /** The last one-word search, so typing one more letter only looks at the songs that matched before. */
  last?: { word: string; keys: Keys[] };
}

export interface SearchResult {
  /** The best `limit` songs, best first. */
  songs: Song[];
  /** Where each of those songs sits in the song list. Lets another thread (the search worker) answer with numbers only. */
  positions: number[];
  /** How many songs match in all. */
  total: number;
}

// Higher is better. A match in the title beats the same match in the artist.
const SCORE = {
  code: 1000,
  codePrefix: 700,
  exact: 500,
  prefix: 300,
  contains: 200,
  jamo: 150,
  chosung: 120,
  roman: 100,
};
const TITLE_BONUS = 1.2;

function makeKeys(song: Song, at: number): Keys {
  const fields = [song.title, song.artist, ...song.aliases].map(normalize);
  return {
    song,
    at,
    text: fields,
    jamo: fields.map(toJamo),
    chosung: fields.map(toChosung),
    roman: fields.map(romanize),
  };
}

/** An empty index. Nothing is computed until `extendIndex` or a search asks for it. */
export function createIndex(songs: Song[]): SearchIndex {
  return { songs, keys: [] };
}

export function isIndexComplete(index: SearchIndex): boolean {
  return index.keys.length >= index.songs.length;
}

/** Makes keys for more songs until `budgetMs` has passed (no limit by default). Returns true when every song has keys. */
export function extendIndex(index: SearchIndex, budgetMs = Infinity, now: () => number = () => performance.now()): boolean {
  const stop = now() + budgetMs;
  while (index.keys.length < index.songs.length) {
    for (let n = 0; n < 200 && index.keys.length < index.songs.length; n += 1) {
      index.keys.push(makeKeys(index.songs[index.keys.length], index.keys.length));
    }
    if (now() >= stop) break;
  }
  return isIndexComplete(index);
}

export function buildIndex(songs: Song[]): SearchIndex {
  const index = createIndex(songs);
  extendIndex(index);
  return index;
}

function textScore(field: string, word: string): number {
  if (field === word) return SCORE.exact;
  if (field.startsWith(word)) return SCORE.prefix;
  return field.includes(word) ? SCORE.contains : 0;
}

/** Best score of one word against one song's field at `i`. 0 means no match. */
function fieldScore(keys: Keys, i: number, word: string, wordJamo: string, chosungOnly: boolean): number {
  const best = Math.max(
    textScore(keys.text[i], word),
    !chosungOnly && keys.jamo[i].includes(wordJamo) ? SCORE.jamo : 0,
    chosungOnly && keys.chosung[i].includes(word) ? SCORE.chosung : 0,
    keys.roman[i].includes(word) ? SCORE.roman : 0,
  );
  return i === 0 ? best * TITLE_BONUS : best;
}

function wordScore(keys: Keys, word: string): number {
  let best = 0;
  if (/^\d+$/.test(word)) {
    for (const machine of MACHINES) {
      const code = keys.song[machine];
      if (code === word) best = Math.max(best, SCORE.code);
      else if (code.startsWith(word)) best = Math.max(best, SCORE.codePrefix);
    }
  }
  const wordJamo = toJamo(word);
  const chosungOnly = isChosungOnly(word);
  for (let i = 0; i < keys.text.length; i += 1) {
    best = Math.max(best, fieldScore(keys, i, word, wordJamo, chosungOnly));
  }
  return best;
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

/** The best `limit` songs matching every word of the query, best first, and how many match in all.
 * An empty query matches every song, A-Z. Only the songs that will be shown are ranked. */
export function searchTop(index: SearchIndex, query: string, limit: number): SearchResult {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  if (words.length === 0) return listSongs(index.songs, limit);
  extendIndex(index);
  // Every song that matches a longer word also matched its beginning, so typing on (사 -> 사랑) only rescans the earlier matches.
  const before = index.last;
  const narrowed = words.length === 1 && before !== undefined && words[0].startsWith(before.word) && isChosungOnly(words[0]) === isChosungOnly(before.word);
  const candidates = narrowed ? (before as NonNullable<typeof before>).keys : index.keys;
  const matched: Keys[] = [];
  const hits: { song: Song; at: number; score: number }[] = [];
  for (const keys of candidates) {
    let total = 0;
    for (const word of words) {
      const score = wordScore(keys, word);
      if (score === 0) {
        total = 0;
        break;
      }
      total += score;
    }
    if (total > 0) {
      hits.push({ song: keys.song, at: keys.at, score: total });
      matched.push(keys);
    }
  }
  index.last = words.length === 1 ? { word: words[0], keys: matched } : undefined;
  const best = smallest(hits, limit, (a, b) => b.score - a.score || compareSongs(a.song, b.song));
  return { songs: best.map((hit) => hit.song), positions: best.map((hit) => hit.at), total: hits.length };
}

/** Every song matching the query, best first. */
export function search(index: SearchIndex, query: string): Song[] {
  return searchTop(index, query, Infinity).songs;
}

/** Searches one song list. The app runs it in a worker (see src/worker/search.worker.ts) and falls back to the page itself. */
export interface Searcher {
  /** Makes search keys for some more songs within `budgetMs`. True when all are ready. */
  warm(budgetMs: number): boolean;
  search(query: string, limit: number): SearchResult;
}

export function createSearcher(songs: Song[]): Searcher {
  const index = createIndex(songs);
  return {
    warm: (budgetMs) => extendIndex(index, budgetMs),
    search: (query, limit) => searchTop(index, query, limit),
  };
}
