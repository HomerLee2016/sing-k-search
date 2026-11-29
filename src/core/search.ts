// Forgiving song search. One query can be any of:
//  - Hangul, even half-typed (봄나 finds 봄날), or initial consonants only (ㅂㄴ finds 봄날)
//  - English or romanized Korean (bomnal, spring day), case and spaces ignored. Spellings that sound alike
//    find each other (bingsu, bingsoo), so do names with a common surname (Lee, Yi, Rhee)
//  - the first letters of a title or name (bn finds 봄날, bts finds BTS)
//  - kana as romaji (sakura finds さくら and サクラ), Chinese characters by Mandarin pinyin, Cantonese, Korean reading,
//    and Simplified or Traditional form (cyx and chenyixun find 陳奕迅), and Japanese surnames (takanashi finds 高梨 and 小鳥遊)
//  - a slip of a letter when nothing matches (saranng finds sarang)
//  - a song number (TJ or KY), to check what a number is
// Several words must all match (아이유 좋은날).

import { isChosungOnly, romanize, toChosung, toJamo } from './hangul';
import { compareSongs, listSongs, normalize, smallest, type SearchResult } from './songlist';
import { MACHINES, type Song } from './songs';

export { compareSongs, listSongs, normalize, smallest, type SearchResult };
import { expandQuery, type Aliases } from './aliases';
import { deriveHan, hasHan, type Derived, type Readings } from './han';
import { hasKana, kanaRomaji, toHiragana, toKatakana } from './kana';
import { surnameDerived } from './names';
import { foldSound, initialsOf, romanizeSpoken, surnameKeys } from './sound';
import { addWord, createVocabulary, suggestWords, type Vocabulary } from './typo';

interface Keys {
  song: Song;
  /** Place of the song in the list. */
  at: number;
  /** Normalized title, artist and aliases. */
  text: string[];
  jamo: string[];
  chosung: string[];
  /** Stage two. Per field: its romanizations (letter by letter, as spoken, usual surname spellings), each folded by sound. */
  sound: string[][];
  /** Stage two. Per field: first letters of each word or syllable, folded by sound. */
  initials: string[];
  /** First letters of the fields made from readings (they start after the title, artist and aliases); undefined means work them out. */
  readingInitials?: (string | undefined)[];
}

/** Search keys are made in two stages, a few songs at a time (see `extendIndex`), so a big list never freezes the page.
 * Stage one (text, Hangul letters, 초성, other scripts) is enough for any search that has no English letters.
 * Stage two (everything typed in English letters: romanization, first letters, pinyin, romaji) is needed by the rest. */
export interface SearchIndex {
  songs: Song[];
  /** Stage one keys of `songs[0 .. keys.length - 1]`. */
  keys: Keys[];
  /** How many songs (from the start) have their stage two keys too. */
  deep: number;
  /** The last one-word search, so typing one more letter only looks at the songs that matched before. */
  last?: { word: string; keys: Keys[] };
  /** Chinese readings of the characters in the song list (made when the site is built). */
  readings?: Readings;
  /** Words of the song list, made the first time a search finds nothing. */
  vocabulary?: Vocabulary;
  /** Other names of artists (B2ST = BEAST = 비스트), see aliases.ts. */
  aliases?: Aliases;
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
/** A song found only through a member of the artist you typed ranks below the artist's own songs. */
const RELATED_FACTOR = 0.5;
/** Where the artist sits among a song's keys (title, artist, aliases ...). */
const ARTIST_FIELD = 1;
/** Most corrected searches tried when nothing matches. */
const MAX_TRIES = 8;

/** Every way a field may be spelled in Latin letters, folded by sound, without repeats. */
function soundKeys(text: string, raw: string, isArtist: boolean): string[] {
  const letters = romanize(text);
  const spoken = romanizeSpoken(text);
  const keys = new Set([foldSound(letters)]);
  if (spoken !== letters) keys.add(foldSound(spoken));
  if (isArtist) for (const key of surnameKeys(raw, (rest) => romanizeSpoken(normalize(rest)))) keys.add(key);
  return [...keys];
}

const CJK_OR_KANA = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

/** More ways to find a field written in Chinese characters or kana: readings, romaji, the other script, the other kanji spelling.
 * `latin` picks the ones typed in English letters (stage two) or the ones typed in a script (stage one). */
function derivedFields(raw: string, isArtist: boolean, readings: Readings | undefined, latin: boolean): Derived[] {
  if (!CJK_OR_KANA.test(raw)) return [];
  const found: Derived[] = readings ? deriveHan(raw, readings) : [];
  if (hasKana(raw)) {
    const { hepburn, kunrei, initials } = kanaRomaji(raw.toLowerCase());
    found.push({ text: hepburn, initials, latin: true });
    if (kunrei !== hepburn) found.push({ text: kunrei, initials, latin: true });
    for (const other of [toHiragana(raw), toKatakana(raw)]) if (other !== raw) found.push({ text: other, initials: '' });
  }
  if (isArtist && hasHan(raw)) found.push(...surnameDerived(raw));
  return found.filter((derived) => Boolean(derived.latin) === latin);
}

/** Stage one: text, Hangul letters and 초성 of the title, artist, aliases, and the fields written in another script. */
function makeKeys(song: Song, at: number, readings: Readings | undefined): Keys {
  const raw = [song.title, song.artist, ...song.aliases];
  const text = raw.map(normalize);
  let readingInitials: (string | undefined)[] | undefined;
  raw.forEach((field, i) => {
    for (const derived of derivedFields(field, i === 1, readings, false)) {
      text.push(normalize(derived.text));
      (readingInitials ??= []).push(derived.initials);
    }
  });
  return { song, at, text, jamo: text.map(toJamo), chosung: text.map(toChosung), sound: [], initials: [], readingInitials };
}

/** Stage two: everything typed in English letters, for the fields of stage one and for pinyin, romaji and the like. */
function deepen(keys: Keys, readings: Readings | undefined): void {
  const { song, text, readingInitials } = keys;
  const raw = [song.title, song.artist, ...song.aliases];
  const base = raw.length;
  keys.sound = text.map((field, i) => soundKeys(field, i < base ? raw[i] : field, i === 1));
  keys.initials = text.map((field, i) => {
    if (i < base) return initialsOf(raw[i]);
    const given = (readingInitials as (string | undefined)[])[i - base];
    return given === undefined ? initialsOf(field) : foldSound(given);
  });
  raw.forEach((field, i) => {
    for (const derived of derivedFields(field, i === 1, readings, true)) {
      const derivedText = normalize(derived.text);
      text.push(derivedText);
      keys.jamo.push(derivedText);
      keys.chosung.push(derivedText);
      keys.sound.push(soundKeys(derivedText, derived.text, false));
      keys.initials.push(foldSound(derived.initials as string)); // every field typed in English letters brings its own first letters
    }
  });
}

/** An empty index. Nothing is computed until `extendIndex` or a search asks for it. */
export function createIndex(songs: Song[], readings?: Readings): SearchIndex {
  return { songs, keys: [], deep: 0, readings };
}

/** True when every song has both stages of keys. */
export function isIndexComplete(index: SearchIndex): boolean {
  return index.deep >= index.songs.length;
}

/** Makes keys for more songs until `budgetMs` has passed (no limit by default): stage one for every song first, then stage two
 * (unless `upTo` is 'text'). Returns true when every song has the stages asked for. */
export function extendIndex(
  index: SearchIndex,
  budgetMs = Infinity,
  now: () => number = () => performance.now(),
  upTo: 'text' | 'sound' = 'sound',
): boolean {
  const stop = now() + budgetMs;
  while (index.keys.length < index.songs.length) {
    for (let n = 0; n < 200 && index.keys.length < index.songs.length; n += 1) {
      index.keys.push(makeKeys(index.songs[index.keys.length], index.keys.length, index.readings));
    }
    if (now() >= stop) return false;
  }
  if (upTo === 'text') return true;
  while (index.deep < index.songs.length) {
    for (let n = 0; n < 100 && index.deep < index.songs.length; n += 1) {
      deepen(index.keys[index.deep], index.readings);
      index.deep += 1;
    }
    if (now() >= stop) return index.deep >= index.songs.length;
  }
  return true;
}

export function buildIndex(songs: Song[], readings?: Readings): SearchIndex {
  const index = createIndex(songs, readings);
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
  /** The word folded by sound, when it is made of Latin letters and digits only and has a letter (otherwise null).
   * Only these words need the stage two keys. */
  sound: string | null;
}

function prepareWord(text: string): Word {
  return {
    text,
    jamo: toJamo(text),
    chosungOnly: isChosungOnly(text),
    isNumber: /^\d+$/.test(text),
    sound: /^[a-z0-9]*[a-z][a-z0-9]*$/.test(text) ? foldSound(text) : null,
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

function wordScore(keys: Keys, word: Word, onlyField?: number): number {
  let best = 0;
  if (onlyField !== undefined) return fieldScore(keys, onlyField, word);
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

interface Hit {
  song: Song;
  at: number;
  score: number;
}

/** Songs among `candidates` that match every word, with their score. */
function scan(candidates: Keys[], words: Word[], onlyField?: number): { hits: Hit[]; matched: Keys[] } {
  const matched: Keys[] = [];
  const hits: Hit[] = [];
  for (const keys of candidates) {
    let total = 0;
    for (const word of words) {
      const score = wordScore(keys, word, onlyField);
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
  return { hits, matched };
}

/** Every word of the song list, made once, the first time a search finds nothing. */
function vocabularyOf(index: SearchIndex): Vocabulary {
  if (!index.vocabulary) {
    const vocabulary = createVocabulary();
    for (const song of index.songs) {
      for (const field of [song.title, song.artist, ...song.aliases]) {
        for (const word of field.split(/\s+/)) addWord(vocabulary, normalize(word));
      }
    }
    index.vocabulary = vocabulary;
  }
  return index.vocabulary;
}

/** When nothing matches: the hits for the first way of swapping one typed word for a nearby word of the song list that finds songs. */
function withSlipFixed(index: SearchIndex, words: Word[]): Hit[] {
  const vocabulary = vocabularyOf(index);
  let tries = 0;
  for (let at = 0; at < words.length; at += 1) {
    for (const suggestion of suggestWords(vocabulary, words[at].text, words[at].sound)) {
      if ((tries += 1) > MAX_TRIES) return [];
      const { hits } = scan(index.keys, words.map((word, i) => (i === at ? prepareWord(suggestion) : word)));
      if (hits.length > 0) return hits;
    }
  }
  return [];
}

/** The hits for one query: every song that matches all its words. Only the first (typed) query keeps `index.last` to narrow typing on.
 * `onlyField` looks in that field of each song only. */
function hitsOf(index: SearchIndex, query: string, typed: boolean, onlyField?: number): Hit[] {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  const prepared = words.map(prepareWord);
  // A search with no English letters (Hangul, 초성, a number) does not wait for the stage two keys.
  extendIndex(index, Infinity, undefined, prepared.some((word) => word.sound !== null) ? 'sound' : 'text');
  // Every song that matches a longer word also matched its beginning, so typing on (사 -> 사랑) only rescans the earlier matches.
  const before = index.last;
  const narrowed = typed && words.length === 1 && before !== undefined && words[0].startsWith(before.word) && isChosungOnly(words[0]) === isChosungOnly(before.word);
  const candidates = narrowed ? (before as NonNullable<typeof before>).keys : index.keys;
  const scanned = scan(candidates, prepared, onlyField);
  if (typed) index.last = words.length === 1 ? { word: words[0], keys: scanned.matched } : undefined;
  return scanned.hits;
}

/** The best `limit` songs matching every word of the query, best first, and how many match in all.
 * An empty query matches every song, A-Z. Only the songs that will be shown are ranked.
 * A query that is an artist alias (B2ST) also finds the artist's other names (BEAST, 비스트) and members (see aliases.ts).
 * When nothing matches, a word that is one slip away from a word of the song list is tried instead. */
export function searchTop(index: SearchIndex, query: string, limit: number): SearchResult {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  if (words.length === 0) return listSongs(index.songs, limit);
  let hits = hitsOf(index, query, true);
  const more = expandQuery(index.aliases, query);
  if (more) {
    // The same song found twice keeps its best score. The typed query's own hits come first and are never replaced by a lower one.
    const best = new Map(hits.map((hit) => [hit.at, hit]));
    const add = (found: Hit[], factor: number): void => {
      for (const hit of found) {
        const score = hit.score * factor;
        const known = best.get(hit.at);
        if (!known || known.score < score) best.set(hit.at, { ...hit, score });
      }
    };
    for (const name of more.names) add(hitsOf(index, name, false), 1);
    for (const name of more.related) add(hitsOf(index, name, false, ARTIST_FIELD), RELATED_FACTOR);
    hits = [...best.values()];
  }
  if (hits.length === 0) hits = withSlipFixed(index, words.map(prepareWord));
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

export function createSearcher(songs: Song[], readings?: Readings, aliases?: Aliases): Searcher {
  const index = createIndex(songs, readings);
  index.aliases = aliases;
  return {
    warm: (budgetMs) => extendIndex(index, budgetMs),
    search: (query, limit) => searchTop(index, query, limit),
  };
}
