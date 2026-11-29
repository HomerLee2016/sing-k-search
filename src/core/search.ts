// Forgiving song search. One query can be any of:
//  - Hangul, even half-typed (봄나 finds 봄날), or initial consonants only (ㅂㄴ finds 봄날)
//  - English or romanized Korean (bomnal, spring day), case and spaces ignored. Spellings that sound alike
//    find each other (bingsu, bingsoo), so do names with a common surname (Lee, Yi, Rhee)
//  - the first letters of a title or name (bn finds 봄날, bts finds BTS)
//  - a song number (TJ or KY), to check what a number is
// Several words must all match (아이유 좋은날).

import { isChosungOnly, romanize, toChosung, toJamo } from './hangul';
import { MACHINES, type Song } from './songs';
import { foldSound, initialsOf, romanizeSpoken, surnameKeys } from './sound';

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
  /** Per field: its romanizations (letter by letter, as spoken, usual surname spellings), each folded by sound. */
  sound: string[][];
  /** Per field: first letters of each word or syllable, folded by sound. */
  initials: string[];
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
  initials: 90,
};
const TITLE_BONUS = 1.2;

/** Every way a field may be spelled in Latin letters, folded by sound, without repeats. */
function soundKeys(text: string, raw: string, isArtist: boolean): string[] {
  const keys = new Set([foldSound(romanize(text)), foldSound(romanizeSpoken(text))]);
  if (isArtist) for (const key of surnameKeys(raw, (rest) => romanizeSpoken(normalize(rest)))) keys.add(key);
  return [...keys];
}

function makeKeys(song: Song, at: number): Keys {
  const raw = [song.title, song.artist, ...song.aliases];
  const fields = raw.map(normalize);
  return {
    song,
    at,
    text: fields,
    jamo: fields.map(toJamo),
    chosung: fields.map(toChosung),
    sound: fields.map((field, i) => soundKeys(field, raw[i], i === 1)),
    initials: raw.map(initialsOf),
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

/** What a query word is, worked out once instead of for every song. */
interface Word {
  text: string;
  jamo: string;
  chosungOnly: boolean;
  isNumber: boolean;
  /** The word folded by sound, when it is made of Latin letters and digits only (otherwise null). */
  sound: string | null;
}

function prepareWord(text: string): Word {
  return {
    text,
    jamo: toJamo(text),
    chosungOnly: isChosungOnly(text),
    isNumber: /^\d+$/.test(text),
    sound: /^[a-z0-9]+$/.test(text) ? foldSound(text) : null,
  };
}

/** Best score of one word against one song's field at `i`. 0 means no match. */
function fieldScore(keys: Keys, i: number, word: Word): number {
  const best = Math.max(
    textScore(keys.text[i], word.text),
    !word.chosungOnly && keys.jamo[i].includes(word.jamo) ? SCORE.jamo : 0,
    word.chosungOnly && keys.chosung[i].includes(word.text) ? SCORE.chosung : 0,
    word.sound !== null && keys.sound[i].some((key) => key.includes(word.sound as string)) ? SCORE.roman : 0,
    word.sound !== null && keys.initials[i].startsWith(word.sound) ? SCORE.initials : 0,
  );
  return i === 0 ? best * TITLE_BONUS : best;
}

function wordScore(keys: Keys, word: Word): number {
  let best = 0;
  if (word.isNumber) {
    for (const machine of MACHINES) {
      const code = keys.song[machine];
      if (code === word.text) best = Math.max(best, SCORE.code);
      else if (code.startsWith(word.text)) best = Math.max(best, SCORE.codePrefix);
    }
  }
  for (let i = 0; i < keys.text.length; i += 1) {
    best = Math.max(best, fieldScore(keys, i, word));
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
  const prepared = words.map(prepareWord);
  extendIndex(index);
  // Every song that matches a longer word also matched its beginning, so typing on (사 -> 사랑) only rescans the earlier matches.
  const before = index.last;
  const narrowed = words.length === 1 && before !== undefined && words[0].startsWith(before.word) && isChosungOnly(words[0]) === isChosungOnly(before.word);
  const candidates = narrowed ? (before as NonNullable<typeof before>).keys : index.keys;
  const matched: Keys[] = [];
  const hits: { song: Song; at: number; score: number }[] = [];
  for (const keys of candidates) {
    let total = 0;
    for (const word of prepared) {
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
