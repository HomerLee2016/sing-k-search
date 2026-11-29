// Hangul helpers for search: split syllables into letters (jamo), get initial consonants (초성),
// and a plain letter-by-letter romanization so "bomnal" finds 봄날.

export const SYLLABLE_START = 0xac00;
export const SYLLABLE_END = 0xd7a3;
const VOWELS_PER_INITIAL = 21 * 28;
const FINALS = 28;

// Compatibility jamo (what a phone keyboard types on its own), in Unicode order.
export const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
export const MEDIALS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
// Index 0 is "no final consonant".
const FINAL_LIST = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// Compound letters split into the keys you press, so a half-typed word still matches.
export const SPLIT: Record<string, string> = {
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
};

export const ROMAN_INITIAL: Record<string, string> = {
  ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss',
  ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h',
};
export const ROMAN_MEDIAL: Record<string, string> = {
  ㅏ: 'a', ㅐ: 'ae', ㅑ: 'ya', ㅒ: 'yae', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'wae',
  ㅚ: 'oe', ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i',
};
export const ROMAN_FINAL: Record<string, string> = {
  '': '', ㄱ: 'k', ㄲ: 'k', ㄳ: 'k', ㄴ: 'n', ㄵ: 'n', ㄶ: 'n', ㄷ: 't', ㄹ: 'l', ㄺ: 'k', ㄻ: 'm', ㄼ: 'l', ㄽ: 'l',
  ㄾ: 'l', ㄿ: 'p', ㅀ: 'l', ㅁ: 'm', ㅂ: 'p', ㅄ: 'p', ㅅ: 't', ㅆ: 't', ㅇ: 'ng', ㅈ: 't', ㅊ: 't', ㅋ: 'k',
  ㅌ: 't', ㅍ: 'p', ㅎ: 't',
};

export interface Parts {
  initial: string;
  medial: string;
  final: string;
}

/** The three letters of one Hangul syllable, or null for any other character. */
export function syllableParts(char: string): Parts | null {
  const code = char.codePointAt(0) ?? 0;
  if (char.length !== 1 || code < SYLLABLE_START || code > SYLLABLE_END) return null;
  const offset = code - SYLLABLE_START;
  return {
    initial: INITIALS[Math.floor(offset / VOWELS_PER_INITIAL)],
    medial: MEDIALS[Math.floor((offset % VOWELS_PER_INITIAL) / FINALS)],
    final: FINAL_LIST[offset % FINALS],
  };
}

function splitLetter(letter: string): string {
  return SPLIT[letter] ?? letter;
}

// Each of the 11,172 syllables is converted once and remembered: indexing a big song list repeats the same syllables constantly.
const jamoCache: (string | undefined)[] = [];
const chosungCache: (string | undefined)[] = [];
const romanCache: (string | undefined)[] = [];

function syllableIndex(char: string): number {
  const code = char.charCodeAt(0);
  return code >= SYLLABLE_START && code <= SYLLABLE_END ? code - SYLLABLE_START : -1;
}

/** Every syllable as the keys typed for it: 봄날 -> ㅂㅗㅁㄴㅏㄹ, 왜 -> ㅇㅗㅐ. Other characters stay. */
export function toJamo(text: string): string {
  let out = '';
  for (const char of text) {
    const at = syllableIndex(char);
    if (at < 0) {
      out += splitLetter(char);
      continue;
    }
    let jamo = jamoCache[at];
    if (jamo === undefined) {
      const parts = syllableParts(char) as Parts;
      jamo = parts.initial + splitLetter(parts.medial) + splitLetter(parts.final);
      jamoCache[at] = jamo;
    }
    out += jamo;
  }
  return out;
}

/** Initial consonants (초성): 방탄소년단 -> ㅂㅌㅅㄴㄷ. Other characters stay. */
export function toChosung(text: string): string {
  let out = '';
  for (const char of text) {
    const at = syllableIndex(char);
    if (at < 0) {
      out += char;
      continue;
    }
    let initial = chosungCache[at];
    if (initial === undefined) {
      initial = (syllableParts(char) as Parts).initial;
      chosungCache[at] = initial;
    }
    out += initial;
  }
  return out;
}

/** True when the text is only Hangul consonants, such as ㅂㅌ (a 초성 search). */
export function isChosungOnly(text: string): boolean {
  return text.length > 0 && [...text].every((char) => INITIALS.includes(char));
}

/** Letter-by-letter romanization with no sound-change rules: 봄날 -> bomnal, 사랑 -> sarang. */
export function romanize(text: string): string {
  let out = '';
  for (const char of text) {
    const at = syllableIndex(char);
    if (at < 0) {
      out += char;
      continue;
    }
    let roman = romanCache[at];
    if (roman === undefined) {
      const parts = syllableParts(char) as Parts;
      roman = ROMAN_INITIAL[parts.initial] + ROMAN_MEDIAL[parts.medial] + ROMAN_FINAL[parts.final];
      romanCache[at] = roman;
    }
    out += roman;
  }
  return out;
}
