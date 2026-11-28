// Forgiving song search. One query can be any of:
//  - Hangul, even half-typed (봄나 finds 봄날), or initial consonants only (ㅂㄴ finds 봄날)
//  - English or romanized Korean (bomnal, spring day), case and spaces ignored
//  - a song number (TJ or KY), to check what a number is
// Several words must all match (아이유 좋은날).

import { isChosungOnly, romanize, toChosung, toJamo } from './hangul';
import { MACHINES, type Song } from './songs';

/** Lowercase, full-width to normal, and drop spaces and punctuation.
 * Hangul letters typed alone (ㄱ-ㅣ) are kept as they are: NFKC would turn them into a different code. */
export function normalize(text: string): string {
  return text
    .replace(/[^\u3131-\u318e]+/g, (part) => part.normalize('NFKC'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

interface Keys {
  song: Song;
  /** Normalized title, artist and aliases. */
  text: string[];
  jamo: string[];
  chosung: string[];
  roman: string[];
}

export interface SearchIndex {
  keys: Keys[];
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

export function buildIndex(songs: Song[]): SearchIndex {
  return {
    keys: songs.map((song) => {
      const fields = [song.title, song.artist, ...song.aliases].map(normalize);
      return {
        song,
        text: fields,
        jamo: fields.map(toJamo),
        chosung: fields.map(toChosung),
        roman: fields.map(romanize),
      };
    }),
  };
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

/** Songs matching every word of the query, best first. An empty query returns every song A-Z. */
export function search(index: SearchIndex, query: string): Song[] {
  const words = query.split(/\s+/).map(normalize).filter(Boolean);
  if (words.length === 0) return index.keys.map((keys) => keys.song).sort(compareSongs);
  const hits: { song: Song; score: number }[] = [];
  for (const keys of index.keys) {
    let total = 0;
    for (const word of words) {
      const score = wordScore(keys, word);
      if (score === 0) {
        total = 0;
        break;
      }
      total += score;
    }
    if (total > 0) hits.push({ song: keys.song, score: total });
  }
  return hits.sort((a, b) => b.score - a.score || compareSongs(a.song, b.song)).map((hit) => hit.song);
}
