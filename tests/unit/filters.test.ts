import { describe, expect, it } from 'vitest';
import { filterSongs, isFiltering, narrowSongs, rememberedFilter, type SongFilter } from '../../src/core/filters';
import { parseSongs } from '../../src/core/songs';

const { songs } = parseSongs(`title,artist,tj,ky,aliases,country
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

describe('narrowSongs', () => {
  it('keeps the list as it is when nothing is typed and nothing is filtered', () => {
    expect(narrowSongs(songs, none, '  ')).toBe(songs);
  });

  it('applies the filter, then the typed words, and keeps the original order', () => {
    expect(titles(narrowSongs(songs, { machine: 'ky', country: 'all', onlyNumbered: true }, ''))).toEqual(['B', 'C', 'D']);
    expect(titles(narrowSongs(songs, { ...none, country: 'JP' }, ''))).toEqual(['B', 'C']);
    expect(titles(narrowSongs(songs, none, 'b'))).toEqual(['B']);
    expect(narrowSongs(songs, { ...none, country: 'JP' }, 'a')).toEqual([]);
  });
});
