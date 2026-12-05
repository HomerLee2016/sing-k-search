import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { artistKey, artistMembers, assignCountries, creditCountries, creditCountry, choiceOf, COUNTRY_CHOICES, COUNTRY_NAME, inCountry, onlyCountry, parseArtists } from '../../src/core/countries';
import { parseSongs, type Song } from '../../src/core/songs';

const song = (artist: string, country = ''): Song => ({ id: artist, title: 'T', artist, tj: '1', ky: '', aliases: [], country });

describe('parseArtists', () => {
  it('reads artist and country, ignoring comments', () => {
    const list = parseArtists('# note\nartist,country\nIU,KR\n"Hello, World",JP\n');
    expect(list.errors).toEqual([]);
    expect(list.countries.get(artistKey('iu'))).toBe('KR');
    expect(list.countries.get(artistKey('Hello, World'))).toBe('JP');
  });

  it('needs the header first', () => {
    expect(parseArtists('').errors).toEqual(['The first row must be the header: artist,country,id']);
    expect(parseArtists('name,country\nIU,KR').errors).toHaveLength(1);
  });

  it('reports a broken quote', () => {
    expect(parseArtists('artist,country\n"IU,KR').errors).toEqual(['Line 2: a quote (") is opened but never closed']);
  });

  it('lists every mistake with its line and leaves the row out', () => {
    const list = parseArtists('artist,country\nGood,KR\n,KR\nBad,Korea\ngood,JP\nToo,many,KR\nMissing');
    expect(list.errors).toEqual([
      'Line 3: artist is empty.',
      'Line 4: country "Korea" must be two capital letters, like KR or JP.',
      'Line 5: good is already on line 2.',
      'Line 6: has 3 fields, expected 2. Put an artist with a comma in "double quotes".',
      'Line 7: has 1 fields, expected 2. Put an artist with a comma in "double quotes".',
    ]);
    expect([...list.countries.keys()]).toEqual(['good']);
  });
});

describe('assignCountries', () => {
  it('uses the song own country first, then the artist, else empty', () => {
    const songs = [song('IU'), song('IU', 'JP'), song('Nobody')];
    assignCountries(songs, parseArtists('artist,country\nＩＵ,KR').countries);
    expect(songs.map((item) => item.country)).toEqual(['KR', 'JP', '']);
  });
});

describe('credits with several artists', () => {
  const countries = parseArtists('artist,country\n周杰伦,TW\n陈奕迅,HK\nIU,KR').countries;
  it('splits a credit into its artists', () => {
    expect(artistMembers('A,B')).toEqual(['A', 'B']);
    expect(artistMembers('A & B / C')).toEqual(['A', 'B', 'C']);
    expect(artistMembers('A feat. B')).toEqual(['A', 'B']);
    expect(artistMembers('A x B')).toEqual(['A', 'B']);
    expect(artistMembers('A(Feat.B & C)')).toEqual(['A', 'B', 'C']);
    expect(artistMembers('A (Duet With B)')).toEqual(['A', 'B']);
    expect(artistMembers('A(With B)')).toEqual(['A', 'B']);
    expect(artistMembers('Solo')).toEqual(['Solo']);
    expect(artistMembers(' , ')).toEqual([]);
  });
  it('takes the country the known artists share, even when another artist is unknown', () => {
    expect(creditCountry('周杰伦,杨瑞代', countries)).toBe('TW');
    expect(creditCountry('IU & 아이유', countries)).toBe('KR');
    expect(creditCountry('周杰伦,陈奕迅', new Map([['周杰伦', 'TW'], ['陈奕迅', 'TW']]))).toBe('TW');
  });
  it('finds the main artist of a credit with a featured artist in brackets', () => {
    expect(creditCountry('IU(Feat.Nobody)', countries)).toBe('KR');
    expect(creditCountry('Nobody(Feat. 周杰伦)', countries)).toBe('TW');
    expect(creditCountry('IU(Feat.周杰伦)', countries)).toBe('KR');
  });
  it('keeps the artist\'s own entry first and leaves unknown artists empty', () => {
    expect(creditCountry('周杰伦', countries)).toBe('TW');
    expect(creditCountry('Nobody,Else', countries)).toBe('');
  });
  it('ranks different countries KR, JP, HK, TW, CN, then global (first listed)', () => {
    const all = new Map([['a', 'KR'], ['b', 'JP'], ['c', 'HK'], ['d', 'TW'], ['e', 'CN'], ['f', 'US'], ['g', 'GB']]);
    expect(creditCountry('b,a', all)).toBe('KR');
    expect(creditCountry('d,b', all)).toBe('JP');
    expect(creditCountry('d,c', all)).toBe('HK');
    expect(creditCountry('e,d', all)).toBe('TW');
    expect(creditCountry('f,e', all)).toBe('CN');
    expect(creditCountry('f,g', all)).toBe('US');
    expect(creditCountry('g,f', all)).toBe('GB');
  });
});

describe('choices', () => {
  it('puts the five named countries under their own entry and the rest under other', () => {
    expect(choiceOf('HK')).toBe('HK');
    expect(choiceOf('US')).toBe('other');
    expect(choiceOf('')).toBe('');
  });

  it('keeps every song for all, and only matching songs for a country', () => {
    const songs = [song('a', 'KR'), song('b', 'TW'), song('c', 'US'), song('d')];
    expect(onlyCountry(songs, 'all')).toBe(songs);
    expect(onlyCountry(songs, 'TW').map((item) => item.artist)).toEqual(['b']);
    expect(onlyCountry(songs, 'other').map((item) => item.artist)).toEqual(['c']);
    expect(inCountry(songs[3], 'all')).toBe(true);
    expect(inCountry(songs[3], 'KR')).toBe(false);
  });

  it('names every choice', () => {
    for (const choice of COUNTRY_CHOICES) expect(COUNTRY_NAME[choice]).toBeTruthy();
  });
});

describe('data/artists.csv', () => {
  // Fails CI when a hand edit breaks the artist list. The message names the line to fix.
  it('has no mistakes', () => {
    const list = parseArtists(readFileSync('data/artists.csv', 'utf8'));
    expect(list.errors).toEqual([]);
    expect(list.countries.size).toBeGreaterThan(0);
  });

  it('only names artists that have songs', () => {
    const artists = new Set(parseSongs(readFileSync('data/songs.csv', 'utf8')).songs.map((item) => artistKey(item.artist)));
    const unused = [...parseArtists(readFileSync('data/artists.csv', 'utf8')).countries.keys()].filter((key) => !artists.has(key));
    expect(unused.slice(0, 5)).toEqual([]);
  });
});

describe('songs with artists from several countries', () => {
  const countries = parseArtists('artist,country\n林俊杰,TW\n蔡卓妍,HK\nS.E.S(SES),KR\nDr.Dre,US').countries;
  it('splits Chinese-script names joined by a dot, not dots inside Latin names', () => {
    expect(artistMembers('林俊杰.蔡卓妍')).toEqual(['林俊杰', '蔡卓妍']);
    expect(artistMembers('F.I.R.信乐团')).toEqual(['F.I.R', '信乐团']);
    expect(artistMembers('S.E.S')).toEqual(['S.E.S']);
    expect(artistMembers('Dr.Dre')).toEqual(['Dr.Dre']);
  });
  it('lists every country of a credit once, best ranked first', () => {
    expect(creditCountries('林俊杰.蔡卓妍', countries)).toEqual(['HK', 'TW']);
    expect(creditCountries('林俊杰.林俊杰', countries)).toEqual(['TW']);
    expect(creditCountries('S.E.S(SES)', countries)).toEqual(['KR']);
    expect(creditCountries('Nobody', countries)).toEqual([]);
  });
  it('keeps the other countries on the song and shows it under each flag', () => {
    const songs = [song('林俊杰.蔡卓妍'), song('林俊杰'), song('林俊杰.蔡卓妍', 'TW')];
    assignCountries(songs, countries);
    expect(songs.map((item) => item.country)).toEqual(['HK', 'TW', 'TW']);
    expect(songs[0].otherCountries).toEqual(['TW']);
    expect(songs[1].otherCountries).toBeUndefined();
    expect(songs[2].otherCountries).toBeUndefined();
    expect(onlyCountry(songs, 'HK').map((item) => item.artist)).toEqual(['林俊杰.蔡卓妍']);
    expect(onlyCountry(songs, 'TW').length).toBe(3);
    expect(inCountry(songs[0], 'JP')).toBe(false);
  });
});

describe('artist ids', () => {
  it('reads files with an id column and rejects a bad or repeated id', () => {
    expect(parseArtists('artist,country,id\nIU,KR,A000001\n周杰伦,TW,A000002').errors).toEqual([]);
    const bad = parseArtists('artist,country,id\nIU,KR,A000001\nBTS,KR,A000001\nJay,TW,7\nX,JP');
    expect(bad.errors).toEqual([
      'Line 3: id A000001 is already on line 2.',
      'Line 4: id "7" must be A and six digits, like A000001.',
      'Line 5: has 2 fields, expected 3. Put an artist with a comma in "double quotes".',
    ]);
    expect([...bad.countries.keys()]).toEqual(['iu']);
  });
});
