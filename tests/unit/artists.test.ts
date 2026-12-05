import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARTIST_ID_PATTERN, artistKey, loadArtists, parseArtists } from '../../src/core/artists';
import { inCountry } from '../../src/core/countries';
import { loadSongs, parseSongs } from '../../src/core/songs';

describe('parseArtists', () => {
  it('reads id, name and country, ignoring comments; the country may be empty', () => {
    const list = parseArtists('# note\nartist,country,id\nIU,KR,A000001\n"Hello, World",JP,A000002\nNobody,,A000003\n');
    expect(list.errors).toEqual([]);
    expect(list.artists.get('A000001')).toEqual({ id: 'A000001', name: 'IU', country: 'KR' });
    expect(list.artists.get('A000002')?.name).toBe('Hello, World');
    expect(list.artists.get('A000003')?.country).toBe('');
  });

  it('needs the header first', () => {
    expect(parseArtists('').errors).toEqual(['The first row must be the header: artist,country,id']);
    expect(parseArtists('artist,id\nIU,A000001').errors).toHaveLength(1);
  });

  it('reports a broken quote', () => {
    expect(parseArtists('artist,country,id\n"IU,KR').errors).toEqual(['Line 2: a quote (") is opened but never closed']);
  });

  it('lists every mistake with its line and leaves the row out', () => {
    const list = parseArtists('artist,country,id\nGood,KR,A000001\nBad id,KR,A2\n,KR,A000003\nBad,Korea,A000004\nTwin id,KR,A000001\ngood,JP,A000006\nToo,many,KR,A000007\nA000008');
    expect(list.errors).toEqual([
      'Line 3: id "A2" must be A and six digits, like A000012.',
      'Line 4: artist is empty.',
      'Line 5: country "Korea" must be two capital letters, like KR or JP, or empty.',
      'Line 6: A000001 is already on line 2.',
      'Line 7: good is already on line 2. Two artists with the same name need different spellings.',
      'Line 8: has 4 fields, expected 3. Put an artist with a comma in "double quotes".',
      'Line 9: has 1 fields, expected 3. Put an artist with a comma in "double quotes".',
    ]);
    expect([...list.artists.keys()]).toEqual(['A000001']);
  });

  it('matches names ignoring case and width', () => {
    expect(artistKey('ＩＵ')).toBe(artistKey('iu'));
  });
});

describe('loadArtists (the fast reader the app uses)', () => {
  it('gives the same artists as parseArtists for the real list', () => {
    const text = readFileSync('data/artists.csv', 'utf8');
    expect(loadArtists(text)).toEqual(parseArtists(text).artists);
  });

  it('handles quotes, comments, blank lines, a BOM and a missing country', () => {
    const sample = '﻿# c\r\nartist,country,id\r\n\r\n"Hi, there" ,JP,A000001\r\nPlain,,A000002\r\n';
    expect([...loadArtists(sample).values()]).toEqual([
      { id: 'A000001', name: 'Hi, there', country: 'JP' },
      { id: 'A000002', name: 'Plain', country: '' },
    ]);
  });

  it('falls back to parseArtists for a broken file', () => {
    expect(loadArtists('artist,country,id\n"Open,KR\n').size).toBe(0);
  });
});

describe('data/artists.csv', () => {
  // Fails CI when a hand edit breaks the artist list. The message names the line to fix.
  it('has no mistakes', () => {
    const list = parseArtists(readFileSync('data/artists.csv', 'utf8'));
    expect(list.errors).toEqual([]);
    expect(list.artists.size).toBeGreaterThan(0);
    expect([...list.artists.keys()].every((id) => ARTIST_ID_PATTERN.test(id))).toBe(true);
  });

  it('only lists artists that have songs', () => {
    const artists = parseArtists(readFileSync('data/artists.csv', 'utf8')).artists;
    const used = new Set(parseSongs(readFileSync('data/songs.csv', 'utf8'), artists).songs.flatMap((song) => song.artists.map((artist) => artist.id)));
    const unused = [...artists.values()].filter((artist) => !used.has(artist.id)).map((artist) => `${artist.id} ${artist.name}`);
    expect(unused.slice(0, 5)).toEqual([]);
  });
});

describe('owner example: a duet of two artists from two countries (5 Dec)', () => {
  it('finds 小酒窝 (TJ 88510, 林俊杰 TW + 蔡卓妍 HK) under HK, TW and no filter', () => {
    const artists = loadArtists(readFileSync('data/artists.csv', 'utf8'));
    const song = loadSongs(readFileSync('data/songs.csv', 'utf8'), artists).songs.find((item) => item.tj === '88510')!;
    expect(song.artists.map((artist) => artist.name)).toEqual(['林俊杰', '蔡卓妍']);
    expect(['all', 'HK', 'TW'].map((choice) => inCountry(song, choice as 'all' | 'HK' | 'TW'))).toEqual([true, true, true]);
  });
});
