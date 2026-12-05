import { describe, expect, it } from 'vitest';
import { buildIndex, compareSongs, createIndex, createSearcher, listSongs, extendIndex, isIndexComplete, normalize, search, searchTop, smallest } from '../../src/core/search';
import { parseAliases } from '../../src/core/aliases';
import { parseNamed } from './named';

const list = parseNamed(`title,artist,tj,ky,aliases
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
    const [a, b] = parseNamed('title,artist,tj,ky,aliases\nSame,B,1,,\nSame,A,2,,').songs;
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
    expect(lazy.keys).toHaveLength(list.songs.length);
    expect(searchTop(lazy, 'bomnal', 5).songs[0].title).toBe('봄날');
    expect(isIndexComplete(lazy)).toBe(true);
  });
});

describe('two stages of keys', () => {
  const songs = list.songs;

  it('a search without English letters makes stage one only, and an English-letter search makes both', () => {
    for (const query of ['봄날', 'ㅂㄴ', '11111', '봄 11111']) {
      const staged = createIndex(songs);
      searchTop(staged, query, 5);
      expect(staged.keys).toHaveLength(songs.length);
      expect(staged.deep).toBe(0);
      expect(isIndexComplete(staged)).toBe(false);
    }
    const both = createIndex(songs);
    searchTop(both, 'bomnal', 5);
    expect(both.deep).toBe(songs.length);
    expect(isIndexComplete(both)).toBe(true);
    const mixed = createIndex(songs);
    searchTop(mixed, '봄날 spring', 5);
    expect(isIndexComplete(mixed)).toBe(true);
  });

  it('finds the same songs whether stage two was made before, after or not at all', () => {
    const queries = ['봄날', 'ㅂㄴ', '봄나', '아이유', '11111', 'dynamite', 'bomnal', 'bn', 'spring day', '봄날 spring', '31111'];
    const full = buildIndex(songs);
    for (const query of queries) {
      const expected = search(full, query).map((song) => song.id);
      const staged = createIndex(songs);
      expect(search(staged, query).map((song) => song.id)).toEqual(expected);
      // Stage one only first, then the rest: the answer is the same.
      const later = createIndex(songs);
      extendIndex(later, Infinity, undefined, 'text');
      expect(search(later, query).map((song) => song.id)).toEqual(expected);
    }
  });

  it('extendIndex can stop after stage one, or in the middle of stage two', () => {
    const many = Array.from({ length: 450 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, artists: [], artist: 'A', tj: String(i + 1), ky: '', aliases: [], country: '' }));
    const lazy = createIndex(many);
    expect(extendIndex(lazy, Infinity, undefined, 'text')).toBe(true);
    expect(lazy.deep).toBe(0);
    let clock = 0;
    const tick = () => (clock += 5);
    expect(extendIndex(lazy, 8, tick)).toBe(false);
    expect(lazy.deep).toBeGreaterThan(0);
    expect(lazy.deep).toBeLessThan(450);
    expect(extendIndex(lazy)).toBe(true);
    expect(lazy.deep).toBe(450);
  });

  it('stops when a budget ends in the middle of stage one', () => {
    const many = Array.from({ length: 450 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, artists: [], artist: 'A', tj: String(i + 1), ky: '', aliases: [], country: '' }));
    const lazy = createIndex(many);
    let clock = 0;
    expect(extendIndex(lazy, 1, () => (clock += 5), 'text')).toBe(false);
    expect(lazy.keys.length).toBeLessThan(450);
  });
});

describe('extendIndex', () => {
  it('stops when the time budget is spent and carries on next call', () => {
    const many = Array.from({ length: 450 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, artists: [], artist: 'A', tj: String(i + 1), ky: '', aliases: [], country: '' }));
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
    parseNamed(`title,artist,tj,ky,aliases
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

describe('search in Japanese and Chinese', () => {
  const readings = {
    陳: ['chen', 'can', '진', '陈', ''],
    奕: ['yi', 'jik', '혁', '', ''],
    迅: ['xun', 'seon', '신', '', ''],
    愛: ['ai', 'oi', '애', '爱', ''],
    情: ['qing', 'cing', '정', '', ''],
    十: ['shi', 'sap', '십', '', ''],
    年: ['nian', 'nin', '년', '', ''],
  } as const;
  const asia = buildIndex(
    parseNamed(`title,artist,tj,ky,aliases
十年,陳奕迅,60001,,
愛情,Someone,60002,,
さくら,森山直太朗,60003,,
サクラ ガール,Band,60004,,
きって,Kana Singer,60005,,
テーマ,高梨康治,60006,,
ありがとう,五木ひろし,60007,,
Plain Title,Plain Artist,60008,,`).songs,
    readings,
  );
  const found = (query: string) => search(asia, query).map((song) => song.title);

  it('finds Chinese characters by Mandarin pinyin, Cantonese, Korean reading and first letters', () => {
    expect(found('chenyixun')).toEqual(['十年']);
    expect(found('shinian')).toEqual(['十年']);
    expect(found('cyx')).toEqual(['十年']);
    expect(found('yik')).toEqual(['十年']);
    expect(found('chanyikseon')).toEqual(['十年']);
    expect(found('cys')).toEqual(['十年']);
    expect(found('진혁신')).toEqual(['十年']);
    expect(found('ㅈㅎㅅ')).toEqual(['十年']);
    expect(found('십년')).toEqual(['十年']);
  });

  it('finds the Simplified and the Traditional form', () => {
    expect(found('陈奕迅')).toEqual(['十年']);
    expect(found('爱情')).toEqual(['愛情']);
    expect(found('愛情')).toEqual(['愛情']);
    expect(found('qing')).toEqual(['愛情']);
  });

  it('finds kana by romaji in both spellings, and either kana script by the other', () => {
    expect(found('sakura')).toContain('さくら');
    expect(found('sakura')).toContain('サクラ ガール');
    expect(found('sakuragaru')).toEqual(['サクラ ガール']); // a long vowel counts once
    expect(found('kitte')).toEqual(['きって']);
    expect(found('sakura gaaru')).toEqual(['サクラ ガール']);
    expect(found('さくら')).toEqual(expect.arrayContaining(['さくら', 'サクラ ガール']));
    expect(found('サクラ')).toEqual(expect.arrayContaining(['さくら', 'サクラ ガール']));
    expect(found('skr')).toContain('さくら');
  });

  it('finds a Japanese surname by romaji and by its other spelling', () => {
    expect(found('takanashi')).toEqual(['テーマ']);
    expect(found('小鳥遊')).toEqual(['テーマ']);
    expect(found('itsukihiroshi')).toEqual(['ありがとう']);
  });

  it('does not change songs without such characters', () => {
    expect(found('plain')).toEqual(['Plain Title']);
  });

  it('works without a readings table', () => {
    const plain = buildIndex(parseNamed('title,artist,tj,ky,aliases\n十年,陳奕迅,60001,,\n').songs);
    expect(search(plain, 'chenyixun')).toEqual([]);
    expect(search(plain, '十年')).toHaveLength(1);
  });
});

describe('search with a slip', () => {
  const slips = buildIndex(
    parseNamed(`title,artist,tj,ky,aliases
사랑해요,Someone,70001,,
Butterfly Garden,Someone,70002,,
abcde1 zzz,A,70003,,
abcde2 zzz,A,70004,,
abcde3 zzz,A,70005,,
abcde4 zzz,A,70006,,
abcde5 zzz,A,70007,,
abcde6 zzz,A,70008,,
fghij1 yyy,B,70009,,
fghij2 yyy,B,70010,,
fghij3 yyy,B,70011,,
fghij4 yyy,B,70012,,
fghij5 yyy,B,70013,,
fghij6 yyy,B,70014,,`).songs,
  );
  const found = (query: string) => search(slips, query).map((song) => song.title);

  it('finds a song when one letter of a word is wrong', () => {
    expect(found('sarangheyo')).toEqual(['사랑해요']);
    expect(found('butterfy')).toEqual(['Butterfly Garden']);
    expect(found('사랑해오')).toEqual(['사랑해요']);
    expect(found('buterflyy garden')).toEqual(['Butterfly Garden']);
    expect(found('garden butterfy')).toEqual(['Butterfly Garden']);
  });

  it('does not guess for short words or when nothing is close', () => {
    expect(found('buty')).toEqual([]);
    expect(found('qwertyuiop')).toEqual([]);
  });

  it('stops after a few tries', () => {
    expect(found('abcdex fghijx')).toEqual([]);
  });

  it('does not fix a search that already finds songs', () => {
    expect(found('butterfly')).toEqual(['Butterfly Garden']);
  });
});

describe('artist aliases', () => {
  const songs = parseNamed(`title,artist,tj,ky,aliases
You,비스트,1,,
Fiction,BEAST,2,,
Solo Song,윤두준,3,,
Mix,비스트 B2ST,6,,
Ocean,Someone Else,4,,
좋은 날,에일리,5,,`).songs;
  const aliases = parseAliases('names,related\n비스트;B2ST;BEAST,윤두준\n에일리;Ailee').aliases;
  const withAliases = createSearcher(songs, undefined, aliases);
  const titles = (query: string) => withAliases.search(query, 10).songs.map((song) => song.title);

  it('finds every name of the artist from any one of them', () => {
    expect(titles('B2ST').sort()).toEqual(['Fiction', 'Mix', 'Solo Song', 'You']);
    expect(titles('비스트').sort()).toEqual(['Fiction', 'Mix', 'Solo Song', 'You']);
    expect(titles('Ailee')).toEqual(['좋은 날']);
  });

  it('ranks the group before its members and counts every song once', () => {
    expect(titles('BEAST')).toEqual(['Fiction', 'You', 'Mix', 'Solo Song']);
    expect(withAliases.search('BEAST', 10).total).toBe(4);
    expect(withAliases.search('BEAST', 1).positions).toEqual([1]);
  });

  it('finds a member by name only in the artist, not in titles', () => {
    expect(titles('윤두준')).toEqual(['Solo Song']);
  });

  it('works inside a longer query and keeps typing one letter at a time working', () => {
    expect(titles('b2st you')).toEqual(['You']);
    expect(titles('b2s')).toEqual(['Mix']);
    expect(titles('b2st')).toHaveLength(4);
  });

  it('is the same as before without aliases, and with a query that is no alias', () => {
    expect(createSearcher(songs).search('B2ST', 10).total).toBe(1);
    expect(titles('ocean')).toEqual(['Ocean']);
    expect(createSearcher(songs, undefined, new Map()).search('B2ST', 10).total).toBe(1);
  });
});
