// Checks on the REAL data files (data/*.csv). They are not unit tests: unit tests (tests/unit) use only the static test data in
// tests/fixtures. A hand edit that breaks a data file fails here, and the message names the line to fix.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAliases } from '../../src/core/aliases';
import { ARTIST_ID_PATTERN, loadArtists, parseArtists } from '../../src/core/artists';
import { inCountry } from '../../src/core/countries';
import { normalize } from '../../src/core/songlist';
import { loadSongs, parseSongs } from '../../src/core/songs';

const read = (name: string) => readFileSync(`data/${name}.csv`, 'utf8');
const artists = parseArtists(read('artists')).artists;

describe('data/artists.csv', () => {
  it('has no mistakes', () => {
    const list = parseArtists(read('artists'));
    expect(list.errors).toEqual([]);
    expect(list.artists.size).toBeGreaterThan(0);
    expect([...list.artists.keys()].every((id) => ARTIST_ID_PATTERN.test(id))).toBe(true);
  });

  it('only lists artists that have songs', () => {
    const used = new Set(parseSongs(read('songs'), artists).songs.flatMap((song) => song.artists.map((artist) => artist.id)));
    const unused = [...artists.values()].filter((artist) => !used.has(artist.id)).map((artist) => `${artist.id} ${artist.name}`);
    expect(unused.slice(0, 5)).toEqual([]);
  });
});

describe('data/songs.csv', () => {
  it('has no mistakes', () => {
    const list = parseSongs(read('songs'), artists);
    expect(list.errors).toEqual([]);
    expect(list.songs.length).toBeGreaterThan(0);
  });

  it('is read the same by the fast reader the app uses', () => {
    expect(loadSongs(read('songs'), loadArtists(read('artists')))).toEqual(parseSongs(read('songs'), artists));
  });

  it('keeps the owner example: 小酒窝 (TJ 88510, 林俊杰 TW + 蔡卓妍 HK) is found under HK, TW and no filter (5 Dec)', () => {
    const song = parseSongs(read('songs'), artists).songs.find((item) => item.tj === '88510')!;
    expect(song.artists.map((artist) => artist.name)).toEqual(['林俊杰', '蔡卓妍']);
    expect((['all', 'HK', 'TW'] as const).map((choice) => inCountry(song, choice))).toEqual([true, true, true]);
  });
});

describe('data/aliases.csv', () => {
  it('has no mistakes', () => {
    const list = parseAliases(read('aliases'));
    expect(list.errors).toEqual([]);
    expect(list.aliases.size).toBeGreaterThan(0);
  });

  it('only lists artists that have songs', () => {
    const names = parseSongs(read('songs'), artists).songs.map((song) => normalize(song.artist)).join('\n');
    const unused = new Set<string>();
    for (const group of new Set([...parseAliases(read('aliases')).aliases.values()].flat())) {
      if (!group.names.some((name) => names.includes(normalize(name)))) unused.add(group.names[0]);
    }
    expect([...unused]).toEqual([]);
  });
});
