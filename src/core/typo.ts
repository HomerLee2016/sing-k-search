// A typo fallback: when nothing matches, find words of the song list that are one slip away from a typed word
// (saranng -> sarang, 사량 -> 사랑) and search with those instead. Only runs on an empty result.

import { toJamo, romanize } from './hangul';
import { foldSound, romanizeSpoken } from './sound';

/** Shortest word (folded Latin letters, or Hangul letters) that gets a correction; short words have too many neighbours. */
const MIN_LATIN = 4;
const MIN_JAMO = 5;
/** Most corrections tried for one word. */
const MAX_SUGGESTIONS = 5;

/** True when `a` becomes `b` by one slip: a letter changed, added, dropped, or two neighbours swapped. Equal words are not one slip. */
export function oneSlipApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

/** Every word of the song list in the two forms a typed word is compared in. */
export interface Vocabulary {
  /** Latin letters folded by sound (Hangul words in their romanization) -> how many times it appears. */
  latin: Map<string, number>;
  /** Hangul letters (jamo) -> the word and how many times it appears. */
  hangul: Map<string, { word: string; count: number }>;
}

export function createVocabulary(): Vocabulary {
  return { latin: new Map(), hangul: new Map() };
}

/** Adds one normalized word (no spaces or punctuation). */
export function addWord(vocabulary: Vocabulary, word: string): void {
  if (/^[a-z0-9]+$/.test(word)) {
    bump(vocabulary.latin, foldSound(word));
  } else if (/[가-힣]/.test(word)) {
    const jamo = toJamo(word);
    const known = vocabulary.hangul.get(jamo);
    if (known) known.count += 1;
    else vocabulary.hangul.set(jamo, { word, count: 1 });
    bump(vocabulary.latin, foldSound(romanizeSpoken(word)));
    bump(vocabulary.latin, foldSound(romanize(word)));
  }
}

function bump(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Words to search for instead of a typed one, most common first. `sound` is the typed word folded by sound when it is Latin letters (else null). */
export function suggestWords(vocabulary: Vocabulary, word: string, sound: string | null): string[] {
  const found: [string, number][] = [];
  if (sound !== null) {
    if (sound.length >= MIN_LATIN) for (const [form, count] of vocabulary.latin) if (oneSlipApart(sound, form)) found.push([form, count]);
  } else {
    const jamo = toJamo(word);
    if (jamo.length >= MIN_JAMO) for (const [form, entry] of vocabulary.hangul) if (oneSlipApart(jamo, form)) found.push([entry.word, entry.count]);
  }
  return found
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SUGGESTIONS)
    .map(([suggestion]) => suggestion);
}
