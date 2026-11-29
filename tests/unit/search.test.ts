import { describe, expect, it } from 'vitest';
import { buildIndex, compareSongs, createIndex, createSearcher, listSongs, extendIndex, isIndexComplete, normalize, search, searchTop, smallest } from '../../src/core/search';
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

describe('smallest', () => {
  const numbers = [5, 3, 9, 1, 7, 3, 8, 2, 6, 4, 0, 11, 10, 12, 13, 14];
  const ascending = (a: number, b: number) => a - b;

  it('sorts everything when most of it is wanted', () => {
    expect(smallest(numbers, 100, ascending)).toEqual([...numbers].sort(ascending));
  });

  it('picks only the smallest few, in order, and keeps the first of equal items', () => {
    expect(smallest(numbers, 3, ascending)).toEqual([0, 1, 2]);
    const pairs = [
      { n: 2, tag: 'a' }, { n: 1, tag: 'b' }, { n: 1, tag: 'c' }, { n: 5, tag: 'd' }, { n: 6, tag: 'e' },
      { n: 7, tag: 'f' }, { n: 8, tag: 'g' }, { n: 9, tag: 'h' }, { n: 10, tag: 'i' }, { n: 11, tag: 'j' },
    ];
    expect(smallest(pairs, 2, (a, b) => a.n - b.n).map((pair) => pair.tag)).toEqual(['b', 'c']);
  });
});

describe('searchTop', () => {
  it('returns the best few and the full match count', () => {
    const result = searchTop(index, '날', 2);
    expect(result.songs.map((song) => song.title)).toEqual(titles('날').slice(0, 2));
    expect(result.total).toBe(titles('날').length);
    expect(result.total).toBeGreaterThan(2);
  });

  it('lists the first songs A-Z for an empty query, with the full count', () => {
    const result = searchTop(index, '', 2);
    expect(result.songs.map((song) => song.title)).toEqual(['날씨', '밤편지']);
    expect(result.total).toBe(list.songs.length);
  });

  it('makes the search keys on the first search, not before', () => {
    const lazy = createIndex(list.songs);
    expect(lazy.keys).toHaveLength(0);
    searchTop(lazy, '', 3);
    expect(lazy.keys).toHaveLength(0);
    expect(searchTop(lazy, '봄날', 5).songs[0].title).toBe('봄날');
    expect(isIndexComplete(lazy)).toBe(true);
  });
});

describe('extendIndex', () => {
  it('stops when the time budget is spent and carries on next call', () => {
    const many = Array.from({ length: 450 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, artist: 'A', tj: String(i + 1), ky: '', aliases: [], country: '' }));
    const lazy = createIndex(many);
    let clock = 0;
    const tick = () => (clock += 5);
    expect(extendIndex(lazy, 8, tick)).toBe(false);
    expect(lazy.keys.length).toBeGreaterThan(0);
    expect(lazy.keys.length).toBeLessThan(450);
    expect(extendIndex(lazy)).toBe(true);
    expect(lazy.keys).toHaveLength(450);
    expect(extendIndex(lazy)).toBe(true);
  });

  it('uses the real clock by default', () => {
    expect(extendIndex(createIndex(list.songs), 1000)).toBe(true);
  });
});

describe('typing on (narrowing)', () => {
  it('gives the same answer as a fresh search, whatever was searched before', () => {
    const words = ['날', '날씨', '봄', '봄나', 'dyn', 'dynamite', 'ㅇㅇ', 'ㅇㅇㅊ', '아이', '아이유', '1111', '11111', 'xyz'];
    for (const word of words) {
      const fresh = createIndex(list.songs);
      expect(search(index, word).map((song) => song.id)).toEqual(search(fresh, word).map((song) => song.id));
    }
  });

  it('does not narrow when the new word is not an extension, or after two words', () => {
    const fresh = createIndex(list.songs);
    expect(search(fresh, '봄').length).toBe(1);
    expect(search(fresh, '날').length).toBeGreaterThan(1);
    expect(search(fresh, '날 씨').map((song) => song.title)).toEqual(['날씨']);
    expect(search(fresh, '날').length).toBeGreaterThan(1);
  });

  it('does not narrow from a 초성 search to a letter search', () => {
    const fresh = createIndex(list.songs);
    search(fresh, 'ㅂ');
    expect(search(fresh, 'ㅂㅗ').length).toBe(search(createIndex(list.songs), 'ㅂㅗ').length);
  });
});

describe('positions and Searcher', () => {
  it('gives the place of each song in the list, for any query', () => {
    for (const query of ['', '날', 'ㅇㅇ', 'dyn']) {
      const { songs, positions } = searchTop(createIndex(list.songs), query, 10);
      expect(positions.map((at) => list.songs[at])).toEqual(songs);
    }
  });

  it('lists songs A-Z without any search keys', () => {
    const result = listSongs(list.songs, 2);
    expect(result.songs.map((song) => song.title)).toEqual(['날씨', '밤편지']);
    expect(result.total).toBe(list.songs.length);
  });

  it('warms up and then answers like searchTop', () => {
    const searcher = createSearcher(list.songs);
    expect(searcher.warm(1000)).toBe(true);
    expect(searcher.search('봄날', 5).songs.map((song) => song.title)).toEqual(['봄날']);
    expect(searcher.search('', 1).songs).toHaveLength(1);
  });
});

describe('search by sound', () => {
  const sound = buildIndex(
    parseSongs(`title,artist,tj,ky,aliases
팥빙수,Somebody,50001,,
Bingsoo,Someone Else,50002,,
Gangnam Style,PSY,50003,,
말하는대로,이적,50004,,
보고싶다,김범수,50005,,
신라의 달밤,박일준,50006,,
Boys Like Girls,Pop Band,50007,,`).songs,
  );
  const found = (query: string) => search(sound, query).map((song) => song.title);

  it('finds old and new spellings of the same word', () => {
    expect(found('bingsu')).toEqual(expect.arrayContaining(['Bingsoo', '팥빙수']));
    expect(found('pingsoo')).toEqual(expect.arrayContaining(['Bingsoo', '팥빙수']));
    expect(found('kangnam')).toEqual(['Gangnam Style']);
  });

  it('finds Hangul as it sounds', () => {
    expect(found('silla')).toEqual(['신라의 달밤']);
    expect(found('sinra')).toEqual(['신라의 달밤']);
  });

  it('finds a person by any usual spelling of the surname', () => {
    expect(found('leejeok')).toEqual(['말하는대로']);
    expect(found('yijeok')).toEqual(['말하는대로']);
    expect(found('parkiljun')).toEqual(['신라의 달밤']);
    expect(found('gimbeomsu')).toEqual(['보고싶다']);
  });

  it('finds by the first letters of a title', () => {
    expect(found('blg')).toEqual(['Boys Like Girls']);
    expect(found('mhndr')).toEqual(['말하는대로']);
    expect(found('sl')).toContain('신라의 달밤');
  });

  it('ranks the real text above a sound-alike', () => {
    expect(found('bingsoo')[0]).toBe('Bingsoo');
  });

  it('finds nothing for letters that are not a spelling', () => {
    expect(found('zzzz')).toEqual([]);
  });

  it('gives the same answer when typed one letter at a time as when typed at once', () => {
    for (const word of ['bingsoo', 'kangnam', 'gimbeomsu', 'blg']) {
      const fresh = buildIndex(sound.songs);
      for (let i = 1; i <= word.length; i += 1) {
        const typed = search(sound, word.slice(0, i)).map((song) => song.id);
        expect(typed).toEqual(search(fresh, word.slice(0, i)).map((song) => song.id));
        fresh.last = undefined;
      }
    }
  });
});
