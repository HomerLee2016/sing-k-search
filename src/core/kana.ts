// Japanese kana (hiragana and katakana) to Latin letters, so "sakura" finds さくら and サクラ.
// Two spellings are made: Hepburn (shi, chi, tsu, fu, ji, sha) and the older Kunrei style (si, ti, tu, hu, zi, sya),
// because both are used for song titles and artists.

const HIRAGANA_START = 0x3041;
const HIRAGANA_END = 0x3096;
const KATAKANA_START = 0x30a1;
const KATAKANA_END = 0x30f6;
const KATAKANA_SHIFT = 0x60;
const SOKUON = 'っ';
const LONG_MARK = 'ー';

// One entry per kana: Hepburn, then Kunrei when it differs.
const BASIC: Record<string, [string] | [string, string]> = {};
function add(kana: string, romaji: string[], kunrei: Record<number, string> = {}): void {
  [...kana].forEach((char, i) => {
    BASIC[char] = kunrei[i] === undefined ? [romaji[i]] : [romaji[i], kunrei[i]];
  });
}
add('あいうえお', ['a', 'i', 'u', 'e', 'o']);
add('かきくけこ', ['ka', 'ki', 'ku', 'ke', 'ko']);
add('さしすせそ', ['sa', 'shi', 'su', 'se', 'so'], { 1: 'si' });
add('たちつてと', ['ta', 'chi', 'tsu', 'te', 'to'], { 1: 'ti', 2: 'tu' });
add('なにぬねの', ['na', 'ni', 'nu', 'ne', 'no']);
add('はひふへほ', ['ha', 'hi', 'fu', 'he', 'ho'], { 2: 'hu' });
add('まみむめも', ['ma', 'mi', 'mu', 'me', 'mo']);
add('やゆよ', ['ya', 'yu', 'yo']);
add('らりるれろ', ['ra', 'ri', 'ru', 're', 'ro']);
add('わゐゑをん', ['wa', 'i', 'e', 'o', 'n']);
add('がぎぐげご', ['ga', 'gi', 'gu', 'ge', 'go']);
add('ざじずぜぞ', ['za', 'ji', 'zu', 'ze', 'zo'], { 1: 'zi' });
add('だぢづでど', ['da', 'ji', 'zu', 'de', 'do'], { 1: 'di', 2: 'du' });
add('ばびぶべぼ', ['ba', 'bi', 'bu', 'be', 'bo']);
add('ぱぴぷぺぽ', ['pa', 'pi', 'pu', 'pe', 'po']);
add('ゔ', ['vu']);

// A small ゃ ゅ ょ after a kana of the い column: きゃ = kya, しゃ = sha / sya, ちゅ = chu / tyu.
const YOUON: Record<string, string> = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
// Small vowels after other kana (ファ fa, ティ ti, ウィ wi); the first letters stay, the vowel is replaced.
const SMALL_VOWEL: Record<string, string> = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };

export interface KanaRomaji {
  hepburn: string;
  kunrei: string;
  /** First letter of every sound (mora): さくら -> s k r. Long marks and the small tsu add none. */
  initials: string;
}

/** Katakana to hiragana; everything else stays. */
export function toHiragana(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    out += code >= KATAKANA_START && code <= KATAKANA_END ? String.fromCharCode(code - KATAKANA_SHIFT) : char;
  }
  return out;
}

/** Hiragana to katakana; everything else stays. */
export function toKatakana(text: string): string {
  let out = '';
  for (const char of text) {
    const code = char.charCodeAt(0);
    out += code >= HIRAGANA_START && code <= HIRAGANA_END ? String.fromCharCode(code + KATAKANA_SHIFT) : char;
  }
  return out;
}

/** True when the text holds any hiragana or katakana. */
export function hasKana(text: string): boolean {
  return /[ぁ-ゖァ-ヺー]/.test(text);
}

function lastVowel(romaji: string): string {
  return romaji.match(/[aiueo](?=[^aiueo]*$)/)?.[0] ?? '';
}

/** Kana as Latin letters. Other characters stay as they are. Expects lowercase for the Latin letters. */
export function kanaRomaji(text: string): KanaRomaji {
  const chars = [...toHiragana(text)];
  let hepburn = '';
  let kunrei = '';
  let initials = '';
  let doubled = false;
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    const next = chars[i + 1];
    const entry = BASIC[char];
    if (char === SOKUON) {
      doubled = true;
    } else if (char === LONG_MARK) {
      hepburn += lastVowel(hepburn);
      kunrei += lastVowel(kunrei);
    } else if (!entry) {
      hepburn += char;
      kunrei += char;
      doubled = false;
    } else {
      let [h, k = h] = entry;
      initials += h[0];
      if (next in YOUON && h.length > 1 && h.endsWith('i')) {
        // しゃ: the い column kana loses its vowel and takes the new one: kya, sha (Hepburn) or sya (Kunrei), cha, ja.
        h = (['shi', 'chi', 'ji'].includes(h) ? h.slice(0, -1) : `${h.slice(0, -1)}y`) + YOUON[next];
        k = `${k.slice(0, -1)}y${YOUON[next]}`;
        i += 1;
      } else if (next in SMALL_VOWEL) {
        // ファ: the consonant stays and the vowel changes: fa, ti, wi, she, je.
        h = (h === 'u' ? 'w' : h.replace(/[aiueo]$/, '')) + SMALL_VOWEL[next];
        k = h;
        i += 1;
      }
      if (doubled) {
        // っ doubles the next consonant: きって = kitte. Before ch it is t: まっちゃ = matcha.
        h = (h.startsWith('ch') ? 't' : h[0]) + h;
        k = k[0] + k;
        doubled = false;
      }
      hepburn += h;
      kunrei += k;
    }
  }
  return { hepburn, kunrei, initials };
}
