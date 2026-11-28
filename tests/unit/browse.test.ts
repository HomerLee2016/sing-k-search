import { describe, expect, it } from 'vitest';
import { artistGroups, TOP_SIZE, topSongs } from '../../src/core/browse';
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

describe('topSongs', () => {
  it('ranks opened songs, most first, ties A-Z, and skips unopened ones', () => {
    const opens = { [songId('Gee', '소녀시대')]: 1, [songId('B song', 'IU')]: 3, [songId('A song', 'IU')]: 3 };
    expect(topSongs(songs, opens).map((song) => song.title)).toEqual(['A song', 'B song', 'Gee']);
    expect(topSongs(songs, {})).toEqual([]);
  });

  it(`shows at most ${TOP_SIZE} by default, or the size given`, () => {
    const opens = Object.fromEntries(songs.map((song) => [song.id, 1]));
    expect(topSongs(songs, opens, 2)).toHaveLength(2);
    expect(topSongs(songs, opens)).toHaveLength(songs.length);
  });
});
