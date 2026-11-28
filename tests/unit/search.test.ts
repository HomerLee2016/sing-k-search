import { describe, expect, it } from 'vitest';
import { buildIndex, compareSongs, normalize, search } from '../../src/core/search';
import { parseSongs } from '../../src/core/songs';

const list = parseSongs(`title,artist,tj,ky,aliases
봄날,방탄소년단 (BTS),11111,22222,Spring Day
좋은 날,아이유 (IU),11112,22223,Good Day
밤편지,아이유 (IU),11113,,Through the Night
Dynamite,방탄소년단 (BTS),31111,22224,다이너마이트
날씨,Someone,40000,11111,
APT.,로제 (ROSÉ) & Bruno Mars,11120,22230,아파트;apartment`);
const index = buildIndex(list.songs);
const titles = (query: string) => search(index, query).map((song) => song.title);

describe('normalize', () => {
  it('drops case, spaces, punctuation and full-width forms', () => {
    expect(normalize(' Good-Day! ')).toBe('goodday');
    expect(normalize('ＡＰＴ.')).toBe('apt');
    expect(normalize('좋은 날')).toBe('좋은날');
    expect(normalize('ㅂ ㄴ')).toBe('ㅂㄴ');
  });
});

describe('search', () => {
  it('lists every song A-Z for an empty query', () => {
    expect(list.errors).toEqual([]);
    // Korean collation: Hangul titles first, then Latin.
    expect(titles('  ')).toEqual(['날씨', '밤편지', '봄날', '좋은 날', 'APT.', 'Dynamite']);
  });

  it('finds Korean titles, ignoring spaces', () => {
    expect(titles('좋은날')[0]).toBe('좋은 날');
    expect(titles('봄날')[0]).toBe('봄날');
  });

  it('finds half-typed Hangul', () => {
    expect(titles('봄나')).toEqual(['봄날']);
    expect(titles('밤펴')).toEqual(['밤편지']);
    expect(titles('봄ㄴ')).toEqual(['봄날']);
  });

  it('finds initial consonants (초성)', () => {
    expect(titles('ㅂㄴ')).toEqual(['봄날']);
    expect(titles('ㅂㅍㅈ')).toEqual(['밤편지']);
    expect(titles('ㅂㅌㅅㄴㄷ')).toEqual(['봄날', 'Dynamite']);
  });

  it('finds romanized Korean and English aliases', () => {
    expect(titles('bomnal')).toEqual(['봄날']);
    expect(titles('spring day')).toEqual(['봄날']);
    expect(titles('apartment')).toEqual(['APT.']);
    expect(titles('아파트')).toEqual(['APT.']);
  });

  it('needs every word to match, across title and artist', () => {
    expect(titles('아이유 날')).toEqual(['좋은 날']);
    expect(titles('iu night')).toEqual(['밤편지']);
    expect(titles('bts zzz')).toEqual([]);
  });

  it('ranks a title match above an artist match', () => {
    // "날" is in two titles; the exact title "날씨" prefix and "봄날"/"좋은 날" contains.
    expect(titles('날')[0]).toBe('날씨');
  });

  it('finds songs by number, exact numbers first', () => {
    expect(titles('11111')).toEqual(['날씨', '봄날']);
    expect(titles('1111')).toEqual(['날씨', '밤편지', '봄날', '좋은 날']);
    expect(titles('2223')).toEqual(['APT.']);
    expect(titles('22223')).toEqual(['좋은 날']);
  });

  it('returns nothing when nothing matches', () => {
    expect(titles('zzzz')).toEqual([]);
  });
});

describe('compareSongs', () => {
  it('sorts by title, then artist', () => {
    const [a, b] = parseSongs('title,artist,tj,ky,aliases\nSame,B,1,,\nSame,A,2,,').songs;
    expect(compareSongs(a, b)).toBeGreaterThan(0);
  });
});
