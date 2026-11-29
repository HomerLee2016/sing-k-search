import { describe, expect, it } from 'vitest';
import { romanize } from '../../src/core/hangul';
import { foldSound, initialsOf, romanizeSpoken, surnameKeys } from '../../src/core/sound';

describe('foldSound', () => {
  it('gives the old and new spellings of the same word one key', () => {
    expect(foldSound('bingsu')).toBe(foldSound('bingsoo'));
    expect(foldSound('bingsu')).toBe(foldSound('pingsu'));
    expect(foldSound('gangnam')).toBe(foldSound('kangnam'));
    expect(foldSound('seoul')).toBe(foldSound('seoul'));
    expect(foldSound('chan')).toBe(foldSound('jan'));
    expect(foldSound('zzzz')).toBe('jj');
    expect(foldSound('aaa')).toBe('aa');
  });

  it('keeps other characters and does not change an empty string', () => {
    expect(foldSound('')).toBe('');
    expect(foldSound('2ne1')).toBe('2ne1');
    expect(foldSound('봄날')).toBe('봄날');
  });

  it('keeps half a word as the start of the whole word, so typing ahead still matches', () => {
    for (const word of ['bingsoo', 'butterfly', 'ssaekk', 'chrysanthemum']) {
      for (let i = 1; i <= word.length; i += 1) {
        expect(foldSound(word).startsWith(foldSound(word.slice(0, i)))).toBe(true);
      }
    }
  });
});

describe('romanizeSpoken', () => {
  it.each([
    ['신라', 'silla'],
    ['설날', 'seollal'],
    ['종로', 'jongno'],
    ['독립', 'dongnip'],
    ['국물', 'gungmul'],
    ['십리', 'simni'],
    ['앞에', 'ape'],
    ['읽어', 'ilgeo'],
    ['많아', 'mana'],
    ['있어', 'isseo'],
    ['좋아', 'joa'],
    ['입학', 'ipak'],
    ['좋다', 'jota'],
    ['먹는', 'meongneun'],
    ['봄날', 'bomnal'],
    ['강아지', 'gangaji'],
    ['불만', 'bulman'],
    ['달라', 'dalla'],
  ])('%s sounds like %s', (text, expected) => {
    expect(romanizeSpoken(text)).toBe(expected);
  });

  it('keeps other characters and starts again after them', () => {
    expect(romanizeSpoken('Day 사랑')).toBe('Day sarang');
    expect(romanizeSpoken('신(라')).toBe('sin(ra');
    expect(romanizeSpoken('')).toBe('');
  });

  it('matches the letter by letter romanization where no sound changes', () => {
    expect(romanizeSpoken('사랑')).toBe(romanize('사랑'));
  });
});

describe('initialsOf', () => {
  it('takes the first letter of every Hangul syllable', () => {
    expect(initialsOf('봄날')).toBe(foldSound('bn'));
    expect(initialsOf('아이유')).toBe(foldSound('aiy'));
    expect(initialsOf('방탄소년단')).toBe(foldSound('btsnd'));
  });

  it('takes the first letter of every other word', () => {
    expect(initialsOf('Boys Like Girls')).toBe(foldSound('blg'));
    expect(initialsOf('BTS')).toBe('p');
    expect(initialsOf('2NE1 (Girls)')).toBe(foldSound('2g'));
  });

  it('mixes both and ignores punctuation', () => {
    expect(initialsOf('아이유 (IU)')).toBe(foldSound('aiyi'));
    expect(initialsOf('')).toBe('');
    expect(initialsOf('  !! ')).toBe('');
  });
});

describe('surnameKeys', () => {
  const keys = (text: string) => surnameKeys(text, (rest) => romanizeSpoken(rest));

  it('gives every usual spelling of the surname', () => {
    expect(keys('이승철')).toContain(foldSound('leeseungcheol'));
    expect(keys('이승철')).toContain(foldSound('yiseungcheol'));
    expect(keys('이승철')).toContain(foldSound('rheeseungcheol'));
    expect(keys('박효신')).toContain(foldSound('parkhyosin'));
    expect(keys('김범수')).toContain(foldSound('gimbeomsu'));
  });

  it('gives nothing without a listed surname', () => {
    expect(keys('아이유')).toEqual([]);
    expect(keys('Eason Chan')).toEqual([]);
    expect(keys('')).toEqual([]);
  });

  it('ignores spaces before the name', () => {
    expect(keys('  최백호').length).toBeGreaterThan(0);
  });
});
