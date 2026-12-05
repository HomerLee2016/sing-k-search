import { describe, expect, it } from 'vitest';
import { parseAliases } from '../../src/core/aliases';
import { artistEntries, artistGroups, byArtistName, byArtistSongs, bySongArtist, bySongNumber, TOP_SIZE, withNumber, recentSongs } from '../../src/core/browse';
import { parseArtists } from '../../src/core/artists';
import { createSearcher } from '../../src/core/search';
import { parseSongs } from '../../src/core/songs';
import { parseNamed } from './named';

const { songs } = parseNamed(`title,artist,tj,ky,aliases
B song,IU,1,,
A song,IU,2,,
Gee,소녀시대,3,,
Next,aespa,4,,
Other,iu,5,,`);

describe('artistGroups', () => {
  it('counts songs per artist (one artist whatever the case), Hangul first then A-Z', () => {
    expect(artistGroups(songs)).toEqual([
      { id: 'A000002', artist: '소녀시대', count: 1, country: '' },
      { id: 'A000003', artist: 'aespa', count: 1, country: '' },
      { id: 'A000001', artist: 'IU', count: 3, country: '' },
    ]);
    expect(artistGroups([])).toEqual([]);
  });
  it('takes the artist\'s own country, else the country of a song they are the only artist of', () => {
    const mixed = parseNamed('title,artist,tj,ky,aliases,country\nA,Mix,1,,,\nB,Mix,2,,,JP\nC,Mix,3,,,KR\nD,Own,4,,,JP', { Own: 'KR' }).songs;
    expect(artistGroups(mixed).map(({ artist, count, country }) => ({ artist, count, country }))).toEqual([
      { artist: 'Mix', count: 3, country: 'JP' },
      { artist: 'Own', count: 1, country: 'KR' },
    ]);
  });
  it('counts a song with two artists for each, and keeps one artist apart from another with the same letters', () => {
    const artists = parseArtists('artist,country,id\nDuo A,TW,A000001\nDuo B,HK,A000002').artists;
    const list = parseSongs('title,artist_ids,tj,ky,aliases\nBoth,A000001;A000002,1,,\nOnly A,A000001,2,,\nTwin,A000002,3,,', artists).songs;
    expect(artistGroups(list)).toEqual([
      { id: 'A000001', artist: 'Duo A', count: 2, country: 'TW' },
      { id: 'A000002', artist: 'Duo B', count: 2, country: 'HK' },
    ]);
    expect(list[0].artist).toBe('Duo A, Duo B');
  });
});

describe('recentSongs', () => {
  const idOf = (title: string) => songs.find((song) => song.title === title)!.id;
  const gee = idOf('Gee');
  const b = idOf('B song');
  const a = idOf('A song');

  it('lists the last opened first and skips songs never opened', () => {
    expect(recentSongs(songs, { [gee]: 1, [b]: 1, [a]: 5 }, [b, gee, a]).map((song) => song.title)).toEqual(['B song', 'Gee', 'A song']);
    expect(recentSongs(songs, {}, [])).toEqual([]);
  });

  it('puts songs opened before the last-opened list existed after the others: most opened first, ties A-Z', () => {
    const opens = { [gee]: 1, [b]: 3, [a]: 3 };
    expect(recentSongs(songs, opens, []).map((song) => song.title)).toEqual(['A song', 'B song', 'Gee']);
    expect(recentSongs(songs, opens, [gee]).map((song) => song.title)).toEqual(['Gee', 'A song', 'B song']);
  });

  it(`shows at most ${TOP_SIZE} by default, or the size given`, () => {
    const opens = Object.fromEntries(songs.map((song) => [song.id, 1]));
    expect(recentSongs(songs, opens, [], 2)).toHaveLength(2);
    expect(recentSongs(songs, opens, [])).toHaveLength(songs.length);
  });
});

describe('artist search uses the song search engine', () => {
  const aliases = parseAliases('names,related\nIU;아이유,aespa').aliases;
  const groups = [{ id: 'A000001', artist: '아이유', count: 1, country: '' }, { id: 'A000002', artist: 'aespa', count: 2, country: '' }, { id: 'A000003', artist: '소녀시대', count: 3, country: '' }, { id: 'A000004', artist: 'IU', count: 1, country: '' }];
  const find = (query: string) => createSearcher(artistEntries(groups), undefined, aliases).search(query, Infinity).positions.map((at) => groups[at].artist);

  it('makes one entry per artist', () => {
    expect(artistEntries(groups.slice(0, 1))).toEqual([{ id: 'A000001', title: '', artists: [], artist: '아이유', tj: '', ky: '', aliases: [], country: '' }]);
  });
  it('finds an artist by another name, its members, half-typed Hangul, 초성 and romanization', () => {
    expect(find('IU')).toContain('아이유');
    expect(find('소녀시')).toEqual(['소녀시대']);
    expect(find('ㅅㄴㅅㄷ')).toEqual(['소녀시대']);
    expect(find('sonyeo')).toEqual(['소녀시대']);
    expect(find('zzzqq')).toEqual([]);
  });
});

describe('sort orders', () => {
  const groups = artistGroups(songs);
  const titles = (list: typeof songs) => list.map((song) => song.title);

  it('sorts artists by name, or by song count with ties by name', () => {
    expect([...groups].sort(byArtistName).map((g) => g.artist)).toEqual(['소녀시대', 'aespa', 'IU']);
    expect([...groups].sort(byArtistSongs).map((g) => g.artist)).toEqual(['IU', '소녀시대', 'aespa']);
  });

  it('sorts songs by artist, then title', () => {
    expect(titles([...songs].sort(bySongArtist))).toEqual(['Gee', 'Next', 'A song', 'B song', 'Other']);
  });

  it('sorts songs by number, lowest first, no number last, ties by title', () => {
    expect(titles([...songs].sort(bySongNumber('tj')))).toEqual(['B song', 'A song', 'Gee', 'Next', 'Other']);
    expect(titles([...songs].sort(bySongNumber('ky')))).toEqual(['A song', 'B song', 'Gee', 'Next', 'Other']);
  });
});

describe('withNumber', () => {
  it('keeps only songs that have a number on that machine', () => {
    expect(withNumber(songs, 'tj')).toHaveLength(songs.length);
    expect(withNumber(songs, 'ky')).toEqual([]);
    expect(withNumber(songs.map((song, i) => ({ ...song, ky: i === 0 ? '9' : '' })), 'ky')).toHaveLength(1);
  });
});
