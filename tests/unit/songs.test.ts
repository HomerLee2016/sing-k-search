import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { legacySongId, loadSongs, parseSongs, songId } from '../../src/core/songs';

const HEADER = 'title,artist,tj,ky,aliases';
const parse = (...lines: string[]) => parseSongs([HEADER, ...lines].join('\n'));

describe('parseSongs', () => {
  it('reads songs, aliases and the notice', () => {
    const list = parseSongs(`# notice: Sample numbers\n${HEADER}\n봄날,BTS,12345,54321,Spring Day; bom nal ;\nGee,소녀시대,,4321,`);
    expect(list.errors).toEqual([]);
    expect(list.notice).toBe('Sample numbers');
    expect(list.songs).toEqual([
      { id: 'TJ012345', title: '봄날', artist: 'BTS', tj: '12345', ky: '54321', aliases: ['Spring Day', 'bom nal'], country: '' },
      { id: 'KY004321', title: 'Gee', artist: '소녀시대', tj: '', ky: '4321', aliases: [], country: '' },
    ]);
  });

  it('has no notice without a notice comment', () => {
    expect(parse('A,B,1,2,').notice).toBe('');
  });

  it('needs the header row first', () => {
    expect(parseSongs('').errors).toEqual([`The first row must be the header: ${HEADER} (and optionally ,country)`]);
    expect(parseSongs('name,singer\nA,B').errors).toHaveLength(1);
    expect(parseSongs('Title,Artist,TJ,KY,Aliases\nA,B,1,,').songs).toHaveLength(1);
  });

  it('reports a broken quote and stops', () => {
    const list = parse('"A,B,1,2,');
    expect(list.songs).toEqual([]);
    expect(list.errors).toEqual(['Line 2: a quote (") is opened but never closed']);
  });

  it('lists every mistake with its line and leaves the row out', () => {
    const list = parse(
      'Good,One,100,200,',
      ',No title,101,,',
      'No artist,,102,,',
      'No code,X,,,',
      'Bad code,X,12a,,',
      'Too long,X,,12345678,',
      'Good,One,103,,',
      'Twin code,Y,100,,',
      'Twin ky,Y,,200,',
      'Too,many,1,2,a,b',
    );
    expect(list.songs.map((song) => song.title)).toEqual(['Good', 'Good']);
    expect(list.errors).toEqual([
      'Line 3: title is empty.',
      'Line 4: artist is empty.',
      'Line 5: needs a tj or ky number.',
      'Line 6: tj "12a" must be digits only (up to 7).',
      'Line 7: ky "12345678" must be digits only (up to 7).',
      'Line 9: tj 100 is already used on line 2.',
      'Line 10: ky 200 is already used on line 2.',
      'Line 11: country "b" must be two capital letters, like KR or JP.',
    ]);
  });

  it('reads the same title and artist twice as two songs when their codes differ', () => {
    expect(legacySongId('Gee', 'SNSD')).toBe(legacySongId('ＧＥＥ', 'snsd'));
    const list = parse('Gee,SNSD,1,,', 'ＧＥＥ,snsd,2,,', 'Gee,SNSD,,30,');
    expect(list.errors).toEqual([]);
    expect(list.songs.map((song) => song.id)).toEqual(['TJ000001', 'TJ000002', 'KY000030']);
  });

  it('still refuses the same code twice', () => {
    expect(parse('Gee,SNSD,1,,', 'Gee,SNSD,1,,').errors).toEqual(['Line 3: tj 1 is already used on line 2.']);
  });
});

describe('song ids', () => {
  it('is the TJ number, or the KY number when there is no TJ, padded to six digits', () => {
    expect(songId('7000', '123')).toBe('TJ007000');
    expect(songId('', '123')).toBe('KY000123');
    expect(songId('1234567', '')).toBe('TJ1234567');
  });

  it('does not change when the title or the artist is tidied', () => {
    expect(parse('Old title,Old artist,7000,,').songs[0].id).toBe(parse('New title,New artist,7000,,').songs[0].id);
  });
});

describe('the optional country column', () => {
  it('reads a country, with or without the header column', () => {
    const list = parseSongs(`${HEADER},country\nA,B,1,,,JP\nC,D,2,,,`);
    expect(list.errors).toEqual([]);
    expect(list.songs.map((song) => song.country)).toEqual(['JP', '']);
    expect(parseSongs(`${HEADER}\nA,B,1,,`).songs[0].country).toBe('');
    expect(loadSongs(`${HEADER},country\nA,B,1,,,TW\n`).songs[0].country).toBe('TW');
  });

  it('names the line of a bad country code', () => {
    const list = parseSongs(`${HEADER},country\nA,B,1,,,jp\nC,D,2,,,Japan`);
    expect(list.errors).toEqual([
      'Line 2: country "jp" must be two capital letters, like KR or JP.',
      'Line 3: country "Japan" must be two capital letters, like KR or JP.',
    ]);
  });

  it('allows seven fields at most', () => {
    expect(parseSongs(`${HEADER},country\nA,B,1,,,JP,x`).errors[0]).toContain('expected at most 6');
  });
});

describe('data/songs.csv', () => {
  // Fails CI when a hand edit breaks the song list. The message names the line to fix.
  it('has no mistakes', () => {
    const list = parseSongs(readFileSync('data/songs.csv', 'utf8'));
    expect(list.errors).toEqual([]);
    expect(list.songs.length).toBeGreaterThan(0);
  });
});

describe('loadSongs (the fast reader the app uses)', () => {
  const text = readFileSync('data/songs.csv', 'utf8');

  it('gives the same songs as parseSongs for the real song list', () => {
    expect(loadSongs(text)).toEqual(parseSongs(text));
  });

  it('handles quotes, aliases, comments, blank lines, a BOM and Windows line endings like parseSongs', () => {
    const sample = '﻿# notice: hello\r\n# other\r\ntitle,artist,tj,ky,aliases\r\n\r\n"Hi, there", Some One ,100,,a; b;\r\nPlain,Two,,200,\r\n';
    expect(loadSongs(sample)).toEqual(parseSongs(sample));
    expect(loadSongs(sample).notice).toBe('hello');
    expect(loadSongs(sample).songs[0]).toMatchObject({ title: 'Hi, there', artist: 'Some One', aliases: ['a', 'b'] });
  });

  it('falls back to parseSongs for a broken file, so the messages are the same', () => {
    const broken = 'title,artist,tj,ky,aliases\n"Open,Two,100,,\n';
    expect(loadSongs(broken).errors).toEqual(parseSongs(broken).errors);
    expect(loadSongs(broken).errors).toHaveLength(1);
  });

  it('leaves missing fields empty', () => {
    expect(loadSongs('title,artist,tj,ky,aliases\nOnly,One\n').songs[0]).toMatchObject({ tj: '', ky: '', aliases: [] });
  });
});
