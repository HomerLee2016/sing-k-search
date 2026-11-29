import { describe, expect, it } from 'vitest';
import { parseAliases } from '../../src/core/aliases';
import { artistGroups, byArtistName, byArtistSongs, bySongArtist, bySongNumber, filterArtists, TOP_SIZE, withNumber, recentSongs } from '../../src/core/browse';
import { parseSongs, songId } from '../../src/core/songs';

const { songs } = parseSongs(`title,artist,tj,ky,aliases
B song,IU,1,,
A song,IU,2,,
Gee,소녀시대,3,,
Next,aespa,4,,
Other,iu,5,,`);

describe('artistGroups', () => {
  it('counts songs per artist, ignoring case, Hangul first then A-Z', () => {
    expect(artistGroups(songs)).toEqual([
      { artist: '소녀시대', count: 1 },
      { artist: 'aespa', count: 1 },
      { artist: 'IU', count: 3 },
    ]);
    expect(artistGroups([])).toEqual([]);
  });
});

describe('recentSongs', () => {
  const gee = songId('Gee', '소녀시대');
  const b = songId('B song', 'IU');
  const a = songId('A song', 'IU');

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

describe('filterArtists with aliases', () => {
  const aliases = parseAliases('names,related\nIU;아이유,aespa').aliases;
  const groups = [{ artist: '아이유', count: 1 }, { artist: 'aespa', count: 2 }, { artist: '소녀시대', count: 3 }];

  it('finds an artist by another of its names and its members', () => {
    expect(filterArtists(groups, 'IU', aliases).map((g) => g.artist)).toEqual(['아이유', 'aespa']);
    expect(filterArtists(groups, '소녀시', aliases).map((g) => g.artist)).toEqual(['소녀시대']);
    expect(filterArtists(groups, '  ', aliases)).toBe(groups);
  });
});

describe('filterArtists', () => {
  const groups = artistGroups(songs);

  it('keeps everyone for an empty query', () => {
    expect(filterArtists(groups, '  ')).toBe(groups);
  });

  it('matches letters, case-insensitively', () => {
    expect(filterArtists(groups, 'IU').map((g) => g.artist)).toEqual(['IU']);
    expect(filterArtists(groups, 'aes').map((g) => g.artist)).toEqual(['aespa']);
  });

  it('matches half-typed Hangul, 초성 and romanization', () => {
    expect(filterArtists(groups, '소녀시').map((g) => g.artist)).toEqual(['소녀시대']);
    expect(filterArtists(groups, 'ㅅㄴㅅㄷ').map((g) => g.artist)).toEqual(['소녀시대']);
    expect(filterArtists(groups, 'sonyeo').map((g) => g.artist)).toEqual(['소녀시대']);
  });

  it('needs every word, and can find nobody', () => {
    expect(filterArtists(groups, 'iu aespa')).toEqual([]);
    expect(filterArtists(groups, 'zzz')).toEqual([]);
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
