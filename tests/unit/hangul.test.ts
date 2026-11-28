import { describe, expect, it } from 'vitest';
import { isChosungOnly, romanize, syllableParts, toChosung, toJamo } from '../../src/core/hangul';

describe('syllableParts', () => {
  it('splits a syllable into its three letters', () => {
    expect(syllableParts('봄')).toEqual({ initial: 'ㅂ', medial: 'ㅗ', final: 'ㅁ' });
    expect(syllableParts('가')).toEqual({ initial: 'ㄱ', medial: 'ㅏ', final: '' });
    expect(syllableParts('힣')).toEqual({ initial: 'ㅎ', medial: 'ㅣ', final: 'ㅎ' });
  });

  it('returns null for anything that is not one Hangul syllable', () => {
    expect(syllableParts('a')).toBeNull();
    expect(syllableParts('ㄱ')).toBeNull();
    expect(syllableParts('')).toBeNull();
    expect(syllableParts('가나')).toBeNull();
  });
});

describe('toJamo', () => {
  it('spells syllables as typed keys, splitting compound letters', () => {
    expect(toJamo('봄날')).toBe('ㅂㅗㅁㄴㅏㄹ');
    expect(toJamo('왜')).toBe('ㅇㅗㅐ');
    expect(toJamo('닭')).toBe('ㄷㅏㄹㄱ');
    expect(toJamo('ㄳ')).toBe('ㄱㅅ');
  });

  it('keeps other characters', () => {
    expect(toJamo('a1 봄')).toBe('a1 ㅂㅗㅁ');
  });
});

describe('toChosung', () => {
  it('keeps only the first consonant of each syllable', () => {
    expect(toChosung('방탄소년단')).toBe('ㅂㅌㅅㄴㄷ');
    expect(toChosung('APT. 아파트')).toBe('APT. ㅇㅍㅌ');
  });
});

describe('isChosungOnly', () => {
  it('is true only for a run of initial consonants', () => {
    expect(isChosungOnly('ㅂㄴ')).toBe(true);
    expect(isChosungOnly('ㄲ')).toBe(true);
    expect(isChosungOnly('')).toBe(false);
    expect(isChosungOnly('ㅂ나')).toBe(false);
    expect(isChosungOnly('ㅏ')).toBe(false);
    expect(isChosungOnly('ㄳ')).toBe(false);
  });
});

describe('romanize', () => {
  it('spells Korean in Latin letters, letter by letter', () => {
    expect(romanize('봄날')).toBe('bomnal');
    expect(romanize('사랑')).toBe('sarang');
    expect(romanize('아이유')).toBe('aiyu');
    expect(romanize('밤편지')).toBe('bampyeonji');
    expect(romanize('좋은 날')).toBe('joteun nal');
    expect(romanize('Hi 빅뱅')).toBe('Hi bikbaeng');
  });
});
