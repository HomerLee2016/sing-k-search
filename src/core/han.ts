// Chinese characters (Hanzi, Hanja, kanji) turned into things people can type:
//  - Mandarin pinyin and Cantonese (Jyutping, and a Yale-like spelling): 陳奕迅 -> chenyixun, canjikseon, chanyikseon
//  - first letters of those (cyx, cjs, cys)
//  - the Korean reading in Hangul (진혁신), so 초성 and Hangul search work on Hanja
//  - the Simplified and Traditional form (爱 <-> 愛), so either one finds the song
// The per-character table is made at build time from the Unicode Unihan data (see scripts/update-readings.mjs)
// and holds only the characters that appear in the song list.

/** For one character, each empty when unknown: Mandarin, Cantonese (Jyutping, no tone), Korean reading,
 * Simplified form, Traditional form. Readings are lowercase letters a-z without tone marks. */
export type Reading = readonly [mandarin: string, cantonese: string, hangul: string, simplified: string, traditional: string];
export type Readings = Readonly<Record<string, Reading>>;

/** One more way to find a field: text to search, and the first letters to match from the start. */
export interface Derived {
  text: string;
  /** When missing, the first letter of each word is used. */
  initials?: string;
  /** True for text in Latin letters (pinyin, romaji): only English-letter searches use it. False for text in a script people type directly. */
  latin?: boolean;
}

const HAN = /[㐀-䶿一-鿿豈-﫿]/;

export function hasHan(text: string): boolean {
  return HAN.test(text);
}

// Jyutping to a Yale-like spelling that people type: j -> y, z -> j, c -> ch (can -> chan, jik -> yik, zung -> jung).
const YALE_INITIAL: Record<string, string> = { j: 'y', z: 'j', c: 'ch' };

function yale(syllable: string): string {
  return (YALE_INITIAL[syllable[0]] ?? syllable[0]) + syllable.slice(1);
}

/** Ways to find a field that holds Chinese characters. Characters missing from the table are skipped. */
export function deriveHan(raw: string, readings: Readings): Derived[] {
  if (!hasHan(raw)) return [];
  const mandarin: string[] = [];
  const cantonese: string[] = [];
  let hangul = '';
  let simplified = '';
  let traditional = '';
  for (const char of raw.toLowerCase()) {
    const reading = readings[char];
    if (!reading) {
      simplified += char;
      traditional += char;
      continue;
    }
    if (reading[0]) mandarin.push(reading[0]);
    if (reading[1]) cantonese.push(reading[1]);
    hangul += reading[2];
    simplified += reading[3] || char;
    traditional += reading[4] || char;
  }
  const found: Derived[] = [];
  const initials = (syllables: string[]) => syllables.map((syllable) => syllable[0]).join('');
  if (mandarin.length) found.push({ text: mandarin.join(''), initials: initials(mandarin), latin: true });
  if (cantonese.length) {
    found.push({ text: cantonese.join(''), initials: initials(cantonese), latin: true });
    const spoken = cantonese.map(yale);
    found.push({ text: spoken.join(''), initials: initials(spoken), latin: true });
  }
  if (hangul) found.push({ text: hangul });
  const own = raw.toLowerCase();
  for (const form of [simplified, traditional]) {
    if (form !== own) found.push({ text: form, initials: '' });
  }
  return found;
}
