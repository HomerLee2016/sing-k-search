import { describe, expect, it } from 'vitest';
import { artistsInCountry, filterSongs, isFiltering, rememberedFilter, type SongFilter } from '../../src/core/filters';
import { parseNamed } from './named';

const { songs } = parseNamed(`title,artist,tj,ky,aliases,country
A,X,1,,,KR
B,X,2,3,,JP
C,X,,4,,JP
D,X,5,6,,`);
const none: SongFilter = { machine: 'tj', country: 'all', onlyNumbered: false };
const titles = (list: { title: string }[]) => list.map((song) => song.title);

describe('isFiltering', () => {
  it('is false only for all countries without the funnel', () => {
    expect(isFiltering(none)).toBe(false);
    expect(isFiltering({ ...none, country: 'JP' })).toBe(true);
    expect(isFiltering({ ...none, onlyNumbered: true })).toBe(true);
  });
});

describe('filterSongs', () => {
  it('gives the list itself when nothing is filtered', () => {
    expect(filterSongs(songs, none)).toBe(songs);
  });
  it('keeps one country, songs with a number, or both, in order', () => {
    expect(titles(filterSongs(songs, { ...none, country: 'JP' }))).toEqual(['B', 'C']);
    expect(titles(filterSongs(songs, { ...none, onlyNumbered: true }))).toEqual(['A', 'B', 'D']);
    expect(titles(filterSongs(songs, { machine: 'ky', country: 'JP', onlyNumbered: true }))).toEqual(['B', 'C']);
    expect(titles(filterSongs(songs, { machine: 'tj', country: 'JP', onlyNumbered: true }))).toEqual(['B']);
  });
});

describe('rememberedFilter', () => {
  it('gives the same array for the same list and filter, and filters again when either changes', () => {
    const filter = rememberedFilter();
    const jp = { ...none, country: 'JP' as const };
    const first = filter(songs, jp);
    expect(filter(songs, jp)).toBe(first);
    expect(filter(songs, { ...jp })).toBe(first); // equal values count as the same filter
    const ky = filter(songs, { ...jp, machine: 'ky', onlyNumbered: true });
    expect(ky).not.toBe(first);
    expect(filter([...songs], { ...jp, machine: 'ky', onlyNumbered: true })).not.toBe(ky);
  });
  it('passes the list through when nothing is filtered', () => {
    expect(rememberedFilter()(songs, none)).toBe(songs);
  });
});

describe('artistsInCountry', () => {
  const groups = [
    { id: 'A1', artist: 'a', count: 1, country: 'TW' },
    { id: 'A2', artist: 'b', count: 1, country: 'HK' },
    { id: 'A3', artist: 'c', count: 1, country: 'US' },
    { id: 'A4', artist: 'd', count: 1, country: '' },
  ];
  it('keeps every artist for all, including those with no country', () => {
    expect(artistsInCountry(groups, 'all')).toBe(groups);
  });
  it('puts an artist under their own country only, and other countries under other', () => {
    expect(artistsInCountry(groups, 'TW').map((group) => group.artist)).toEqual(['a']);
    expect(artistsInCountry(groups, 'HK').map((group) => group.artist)).toEqual(['b']);
    expect(artistsInCountry(groups, 'other').map((group) => group.artist)).toEqual(['c']);
    expect(artistsInCountry(groups, 'KR')).toEqual([]);
  });
});
