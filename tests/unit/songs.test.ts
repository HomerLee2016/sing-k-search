import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseArtists } from '../../src/core/artists';
import { legacySongId, loadSongs, parseSongs, songId } from '../../src/core/songs';

const HEADER = 'title,artist_ids,tj,ky,aliases';
const ARTISTS = parseArtists(
  'artist,country,id\nBTS,KR,A000001\n소녀시대,KR,A000002\nOne,,A000003\nX,,A000004\nY,,A000005\nSome One,,A000006\nLisa,US,A000007\nRosé,GB,A000008',
).artists;
const parse = (...lines: string[]) => parseSongs([HEADER, ...lines].join('\n'), ARTISTS);

describe('parseSongs', () => {
  it('reads songs, artists, aliases and the notice', () => {
    const list = parseSongs(`# notice: Sample numbers\n${HEADER}\n봄날,A000001,12345,54321,Spring Day; bom nal ;\nGee,A000002,,4321,`, ARTISTS);
    expect(list.errors).toEqual([]);
    expect(list.notice).toBe('Sample numbers');
    expect(list.songs).toEqual([
      { id: 'TJ012345', title: '봄날', artists: [ARTISTS.get('A000001')], artist: 'BTS', tj: '12345', ky: '54321', aliases: ['Spring Day', 'bom nal'], country: 'KR' },
      { id: 'KY004321', title: 'Gee', artists: [ARTISTS.get('A000002')], artist: '소녀시대', tj: '', ky: '4321', aliases: [], country: 'KR' },
    ]);
  });

  it('gives a song with several artists all of them, in order, and a name that joins them', () => {
    const song = parse('APT.,A000008 ; A000007,1,,').songs[0];
    expect(song.artists.map((artist) => artist.id)).toEqual(['A000008', 'A000007']);
    expect(song.artist).toBe('Rosé, Lisa');
    expect(song).toMatchObject({ country: 'GB', otherCountries: ['US'] });
  });

  it('has no notice without a notice comment', () => {
    expect(parse('A,A000003,1,2,').notice).toBe('');
  });

  it('needs the header row first', () => {
    expect(parseSongs('', ARTISTS).errors).toEqual([`The first row must be the header: ${HEADER} (and optionally ,country)`]);
    expect(parseSongs('name,singer\nA,B', ARTISTS).errors).toHaveLength(1);
    expect(parseSongs('title,artist,tj,ky,aliases\nA,A000003,1,,', ARTISTS).errors).toHaveLength(1);
    expect(parseSongs('Title,Artist_IDs,TJ,KY,Aliases\nA,A000003,1,,', ARTISTS).songs).toHaveLength(1);
  });

  it('reports a broken quote and stops', () => {
    const list = parse('"A,A000003,1,2,');
    expect(list.songs).toEqual([]);
    expect(list.errors).toEqual(['Line 2: a quote (") is opened but never closed']);
  });

  it('lists every mistake with its line and leaves the row out', () => {
    const list = parse(
      'Good,A000003,100,200,',
      ',A000003,101,,',
      'No artist,,102,,',
      'Unknown artist,A099999;A000003,104,,',
      'No code,A000004,,,',
      'Bad code,A000004,12a,,',
      'Too long,A000004,,12345678,',
      'Good,A000003,103,,',
      'Twin code,A000005,100,,',
      'Twin ky,A000005,,200,',
      'Too,A000003,1,2,a,b',
    );
    expect(list.songs.map((song) => song.title)).toEqual(['Good', 'Good']);
    expect(list.errors).toEqual([
      'Line 3: title is empty.',
      'Line 4: artist_ids is empty.',
      'Line 5: artist A099999 is not in data/artists.csv.',
      'Line 6: needs a tj or ky number.',
      'Line 7: tj "12a" must be digits only (up to 7).',
      'Line 8: ky "12345678" must be digits only (up to 7).',
      'Line 10: tj 100 is already used on line 2.',
      'Line 11: ky 200 is already used on line 2.',
      'Line 12: country "b" must be two capital letters, like KR or JP.',
    ]);
  });

  it('reads the same title and artist twice as two songs when their codes differ', () => {
    expect(legacySongId('Gee', 'SNSD')).toBe(legacySongId('ＧＥＥ', 'snsd'));
    const list = parse('Gee,A000002,1,,', 'ＧＥＥ,A000002,2,,', 'Gee,A000002,,30,');
    expect(list.errors).toEqual([]);
    expect(list.songs.map((song) => song.id)).toEqual(['TJ000001', 'TJ000002', 'KY000030']);
  });

  it('still refuses the same code twice', () => {
    expect(parse('Gee,A000002,1,,', 'Gee,A000002,1,,').errors).toEqual(['Line 3: tj 1 is already used on line 2.']);
  });

  it('allows seven fields at most', () => {
    expect(parseSongs(`${HEADER},country\nA,A000003,1,,,JP,x`, ARTISTS).errors[0]).toContain('expected at most 6');
  });
});

describe('song ids', () => {
  it('is the TJ number, or the KY number when there is no TJ, padded to six digits', () => {
    expect(songId('7000', '123')).toBe('TJ007000');
    expect(songId('', '123')).toBe('KY000123');
    expect(songId('1234567', '')).toBe('TJ1234567');
  });

  it('does not change when the title or the artist is tidied', () => {
    expect(parse('Old title,A000003,7000,,').songs[0].id).toBe(parse('New title,A000004,7000,,').songs[0].id);
  });
});

describe('the optional country column', () => {
  it('reads a country, with or without the header column; an artist\'s own country is used without one', () => {
    const list = parseSongs(`${HEADER},country\nA,A000003,1,,,JP\nC,A000003,2,,,\nD,A000001,3,,,`, ARTISTS);
    expect(list.errors).toEqual([]);
    expect(list.songs.map((song) => song.country)).toEqual(['JP', '', 'KR']);
    expect(parse('A,A000003,1,,').songs[0].country).toBe('');
    expect(loadSongs(`${HEADER},country\nA,A000003,1,,,TW\n`, ARTISTS).songs[0].country).toBe('TW');
  });

  it('names the line of a bad country code', () => {
    const list = parseSongs(`${HEADER},country\nA,A000003,1,,,jp\nC,A000004,2,,,Japan`, ARTISTS);
    expect(list.errors).toEqual([
      'Line 2: country "jp" must be two capital letters, like KR or JP.',
      'Line 3: country "Japan" must be two capital letters, like KR or JP.',
    ]);
  });
});

describe('data/songs.csv', () => {
  // Fails CI when a hand edit breaks the song list. The message names the line to fix.
  const artists = parseArtists(readFileSync('data/artists.csv', 'utf8')).artists;
  it('has no mistakes', () => {
    const list = parseSongs(readFileSync('data/songs.csv', 'utf8'), artists);
    expect(list.errors).toEqual([]);
    expect(list.songs.length).toBeGreaterThan(0);
  });
});

describe('loadSongs (the fast reader the app uses)', () => {
  const artists = parseArtists(readFileSync('data/artists.csv', 'utf8')).artists;
  const text = readFileSync('data/songs.csv', 'utf8');

  it('gives the same songs as parseSongs for the real song list', () => {
    expect(loadSongs(text, artists)).toEqual(parseSongs(text, artists));
  });

  it('handles quotes, aliases, comments, blank lines, a BOM and Windows line endings like parseSongs', () => {
    const sample = '\uFEFF# notice: hello\r\n# other\r\ntitle,artist_ids,tj,ky,aliases\r\n\r\n"Hi, there", A000006 ,100,,a; b;\r\nPlain,A000004;A000005,,200,\r\n';
    expect(loadSongs(sample, ARTISTS)).toEqual(parseSongs(sample, ARTISTS));
    expect(loadSongs(sample, ARTISTS).notice).toBe('hello');
    expect(loadSongs(sample, ARTISTS).songs[0]).toMatchObject({ title: 'Hi, there', artist: 'Some One', aliases: ['a', 'b'] });
    expect(loadSongs(sample, ARTISTS).songs[1].artist).toBe('X, Y');
  });

  it('falls back to parseSongs for a broken file or an unknown artist, so the messages are the same', () => {
    const broken = 'title,artist_ids,tj,ky,aliases\n"Open,A000003,100,,\n';
    expect(loadSongs(broken, ARTISTS).errors).toEqual(parseSongs(broken, ARTISTS).errors);
    expect(loadSongs(broken, ARTISTS).errors).toHaveLength(1);
    for (const row of ['A,A099999,1,,', 'B,,2,,']) {
      const bad = `title,artist_ids,tj,ky,aliases\n${row}\n`;
      expect(loadSongs(bad, ARTISTS).errors).toEqual(parseSongs(bad, ARTISTS).errors);
      expect(loadSongs(bad, ARTISTS).errors).toHaveLength(1);
    }
  });

  it('leaves missing fields empty', () => {
    expect(loadSongs('title,artist_ids,tj,ky,aliases\nOnly,A000003\n', ARTISTS).songs[0]).toMatchObject({ tj: '', ky: '', aliases: [] });
  });
});
