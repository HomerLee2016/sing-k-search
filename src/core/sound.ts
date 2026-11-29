// Sound-based search keys, so a word is found however it was spelled in Latin letters:
//  - foldSound: Bingsu, Bingsoo and Pingsu become one key; so do Gangnam and Kangnam.
//  - romanizeSpoken: Hangul as it sounds (신라 -> silla), not letter by letter (sinra).
//  - initialsOf: first letters of every word or syllable (봄날 -> bn, Boys Like Girls -> blg).
//  - surnameKeys: common surnames with their usual Latin spellings (이 -> Lee, Yi, Rhee).
// Every key is built when the search index is built, so typing only compares text.

import { INITIALS, MEDIALS, ROMAN_FINAL, ROMAN_INITIAL, ROMAN_MEDIAL, SPLIT, SYLLABLE_END, SYLLABLE_START, syllableParts, type Parts } from './hangul';

const HANGUL = /[\uac00-\ud7a3]/;

// Letters that people swap when they spell Korean (and other words) in Latin letters.
// One letter in, one letter out, so the key of half a word is the start of the key of the whole word.
const SAME_SOUND: Record<string, string> = {
  c: 'j', z: 'j', g: 'k', q: 'k', d: 't', b: 'p', f: 'p', v: 'p', r: 'l', u: 'o',
};

// The same table by character code, which is quicker to read. An empty string means the letter is dropped.
const ASCII_FOLD = Array.from({ length: 128 }, (_, code) => {
  const char = String.fromCharCode(code);
  return char === 'h' ? '' : (SAME_SOUND[char] ?? char);
});

/** A loose key for Latin text: similar sounds share a letter, "h" is dropped and a doubled letter becomes one
 * (oo -> o, kk -> k; zzzz -> jj, so a run of letters that is not a spelling does not match everything).
 * Expects normalized text (lowercase, no spaces). Anything that is not a letter a-z is kept. */
export function foldSound(text: string): string {
  let out = '';
  let last = '';
  let run = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const folded = code < 128 ? ASCII_FOLD[code] : text[i];
    if (folded === '') continue;
    run = folded === last ? run + 1 : 1;
    last = folded;
    if (run % 2 === 1) out += folded;
  }
  return out;
}

/** The sound of the last letter of a final consonant, as the romanization writes it. */
type FinalSound = 'k' | 'n' | 't' | 'l' | 'm' | 'p' | 'ng';

const ASPIRATED: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' };
// A final that is followed by ㄴ or ㅁ turns into its nasal sound: 국물 -> 궁물 (gungmul).
const NASAL_FINAL: Partial<Record<FinalSound, string>> = { k: 'ㅇ', t: 'ㄴ', p: 'ㅁ' };

/** Sound changes between two neighbouring syllables: the new final of `a` and the new initial of `b`, or null when nothing changes.
 * `a` must end in a consonant. */
function link(a: Parts, b: Parts): [final: string, initial: string] | null {
  const rest = SPLIT[a.final]?.[0] ?? '';
  const last = SPLIT[a.final]?.[1] ?? a.final;
  const sound = ROMAN_FINAL[a.final] as FinalSound;

  if (b.initial === 'ㅇ') {
    // The final moves to the next syllable: 앞에 -> ape, 읽어 -> ilgeo. ㅇ stays (ng); ㅎ goes silent.
    if (last === 'ㅇ') return null;
    return [rest, last === 'ㅎ' ? b.initial : last];
  }
  if (b.initial === 'ㅎ' && last in ASPIRATED) return [rest, ASPIRATED[last]]; // 입학 -> ipak
  if (last === 'ㅎ' && b.initial in ASPIRATED) return [rest, ASPIRATED[b.initial]]; // 좋다 -> jota
  if (b.initial === 'ㄴ' || b.initial === 'ㅁ') {
    const nasal = NASAL_FINAL[sound];
    if (nasal) return [nasal, b.initial];
    return sound === 'l' && b.initial === 'ㄴ' ? [a.final, 'ㄹ'] : null; // 설날 -> seollal
  }
  if (b.initial === 'ㄹ') {
    if (sound === 'n') return ['ㄹ', b.initial]; // 신라 -> silla
    // 종로 -> jongno, 독립 -> dongnip
    return sound === 'l' ? null : [NASAL_FINAL[sound] ?? a.final, 'ㄴ'];
  }
  return null;
}

// Each syllable is split once and remembered, as in hangul.ts. Sound changes work on copies.
const partsCache: (Parts | undefined)[] = [];

function partsOf(char: string): Parts | null {
  const code = char.charCodeAt(0);
  if (code < SYLLABLE_START || code > SYLLABLE_END) return null;
  return (partsCache[code - SYLLABLE_START] ??= syllableParts(char) as Parts);
}

/** Hangul as it is spoken: 신라 -> silla, 앞에 -> ape, 국물 -> gungmul. Other characters stay.
 * Covers the common sound changes only; the letter-by-letter romanize() is still searched as well. */
export function romanizeSpoken(text: string): string {
  if (!HANGUL.test(text)) return text;
  const parts: (Parts | string)[] = [];
  for (const char of text) parts.push(partsOf(char) ?? char);
  for (let i = 0; i + 1 < parts.length; i += 1) {
    const a = parts[i];
    const b = parts[i + 1];
    if (typeof a === 'string' || typeof b === 'string' || a.final === '') continue;
    const change = link(a, b);
    if (change) {
      parts[i] = { ...a, final: change[0] };
      parts[i + 1] = { ...b, initial: change[1] };
    }
  }
  let out = '';
  let before = '';
  for (const part of parts) {
    if (typeof part === 'string') {
      out += part;
      before = '';
      continue;
    }
    // ㄹ is "l" after another ㄹ (silla) and "r" before a vowel.
    const initial = part.initial === 'ㄹ' && before === 'l' ? 'l' : ROMAN_INITIAL[part.initial];
    before = ROMAN_FINAL[part.final];
    out += initial + ROMAN_MEDIAL[part.medial] + before;
  }
  return out;
}

const IS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** Expects lowercase text. */
function isWordChar(char: string, code: number): boolean {
  if (code < 128) return (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
  return IS_LETTER_OR_DIGIT.test(char);
}

/** The first letter of every Hangul syllable and of every other word, folded: 봄날 -> pn, Boys Like Girls -> plk. */
export function initialsOf(text: string): string {
  let out = '';
  let inWord = false;
  for (const char of text.toLowerCase()) {
    const code = char.charCodeAt(0);
    if (code >= SYLLABLE_START && code <= SYLLABLE_END) {
      // The first letter of the sound; a syllable that starts with ㅇ takes it from its vowel.
      const offset = code - SYLLABLE_START;
      const initial = ROMAN_INITIAL[INITIALS[Math.floor(offset / 588)]];
      out += (initial || ROMAN_MEDIAL[MEDIALS[Math.floor((offset % 588) / 28)]]).slice(0, 1);
      inWord = true;
    } else if (!isWordChar(char, code)) {
      inWord = false;
    } else if (!inWord) {
      out += char;
      inWord = true;
    }
  }
  return foldSound(out);
}

// How English-language sources usually spell the common Korean surnames.
const SURNAMES: Record<string, string[]> = {
  김: ['kim', 'gim'], 이: ['lee', 'yi', 'rhee', 'i'], 박: ['park', 'bak', 'pak'], 최: ['choi', 'choe'],
  정: ['jung', 'jeong', 'chung'], 강: ['kang', 'gang'], 조: ['cho', 'jo'], 윤: ['yoon', 'yun'],
  장: ['jang', 'chang'], 임: ['lim', 'im', 'yim'], 한: ['han'], 오: ['oh', 'o'], 서: ['seo', 'suh'],
  신: ['shin', 'sin'], 권: ['kwon', 'gwon'], 황: ['hwang'], 안: ['ahn', 'an'], 송: ['song'],
  류: ['ryu', 'yoo', 'yu'], 전: ['jeon', 'jun', 'chun'], 홍: ['hong'], 고: ['ko', 'go', 'koh'],
  문: ['moon', 'mun'], 양: ['yang'], 손: ['son', 'sohn'], 배: ['bae', 'pae'], 백: ['baek', 'paek'],
  허: ['heo', 'huh'], 남: ['nam'], 심: ['shim', 'sim'], 노: ['noh', 'no', 'roh'], 하: ['ha'],
  곽: ['kwak', 'gwak'], 성: ['sung', 'seong'], 차: ['cha'], 주: ['joo', 'ju'], 우: ['woo', 'u'],
  구: ['koo', 'gu', 'ku'], 나: ['na'], 민: ['min'], 진: ['jin'], 지: ['ji', 'chi'], 엄: ['um', 'eom'],
  채: ['chae'], 원: ['won'], 천: ['chun', 'cheon'], 방: ['bang', 'pang'], 공: ['kong', 'gong'],
  현: ['hyun', 'hyeon'], 변: ['byun', 'byeon'], 여: ['yeo', 'yoo'], 추: ['choo', 'chu'], 도: ['do', 'doh'],
  소: ['so', 'soh'], 석: ['seok', 'suk'], 선: ['sun', 'seon'], 설: ['seol', 'sul'], 연: ['yeon', 'yun'],
  기: ['ki', 'gi'], 명: ['myung', 'myeong'], 탁: ['tak'], 용: ['yong'], 은: ['eun'],
};

/** Other Latin spellings of a name that starts with a common surname, folded like foldSound.
 * 이승철 -> keys for leeseungcheol, yiseungcheol, rheeseungcheol... Text without such a surname gives none. */
export function surnameKeys(text: string, rest: (text: string) => string): string[] {
  const chars = [...text.trim()];
  const spellings = SURNAMES[chars[0] ?? ''];
  if (!spellings) return [];
  const tail = rest(chars.slice(1).join(''));
  return spellings.map((spelling) => foldSound(spelling + tail));
}
