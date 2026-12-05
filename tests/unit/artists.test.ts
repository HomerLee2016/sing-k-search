import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARTIST_ID_PATTERN, artistKey, loadArtists, parseArtists } from '../../src/core/artists';
import { parseSongs } from '../../src/core/songs';

describe('parseArtists', () => {
  it('reads id, name and country, ignoring comments; the country may be empty', () => {
    const list = parseArtists('# note\nartist_id,artist,country\nA00001,IU,KR\nA00002,"Hello, World",JP\nA00003,Nobody,\n');
    expect(list.errors).toEqual([]);
    expect(list.artists.get('A00001')).toEqual({ id: 'A00001', name: 'IU', country: 'KR' });
    expect(list.artists.get('A00002')?.name).toBe('Hello, World');
    expect(list.artists.get('A00003')?.country).toBe('');
  });

  it('needs the header first', () => {
    expect(parseArtists('').errors).toEqual(['The first row must be the header: artist_id,artist,country']);
    expect(parseArtists('artist,country\nIU,KR').errors).toHaveLength(1);
  });

  it('reports a broken quote', () => {
    expect(parseArtists('artist_id,artist,country\nA00001,"IU,KR').errors).toEqual(['Line 2: a quote (") is opened but never closed']);
  });

  it('lists every mistake with its line and leaves the row out', () => {
    const list = parseArtists('artist_id,artist,country\nA00001,Good,KR\nA2,Bad id,KR\nA00003,,KR\nA00004,Bad,Korea\nA00001,Twin id,KR\nA00006,good,JP\nA00007,Too,many,KR\nA00008');
    expect(list.errors).toEqual([
      'Line 3: artist_id "A2" must be A and five or more digits, like A00012.',
      'Line 4: artist is empty.',
      'Line 5: country "Korea" must be two capital letters, like KR or JP, or empty.',
      'Line 6: A00001 is already on line 2.',
      'Line 7: good is already on line 2. Two artists with the same name need different spellings.',
      'Line 8: has 4 fields, expected 3. Put an artist with a comma in "double quotes".',
      'Line 9: has 1 fields, expected 3. Put an artist with a comma in "double quotes".',
    ]);
    expect([...list.artists.keys()]).toEqual(['A00001']);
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
    const sample = '﻿# c\r\nartist_id,artist,country\r\n\r\nA00001, "Hi, there" ,JP\r\nA00002,Plain\r\n';
    expect([...loadArtists(sample).values()]).toEqual([
      { id: 'A00001', name: 'Hi, there', country: 'JP' },
      { id: 'A00002', name: 'Plain', country: '' },
    ]);
  });

  it('falls back to parseArtists for a broken file', () => {
    expect(loadArtists('artist_id,artist,country\nA00001,"Open,KR\n').size).toBe(0);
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
