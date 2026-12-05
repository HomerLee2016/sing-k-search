import { describe, expect, it } from 'vitest';
import type { Artist } from '../../src/core/artists';
import { artistCountries, choiceOf, COUNTRY_CHOICES, COUNTRY_NAME, inCountry, onlyCountry } from '../../src/core/countries';
import { parseSongs, type Song } from '../../src/core/songs';

const artist = (name: string, country = ''): Artist => ({ id: `A${name}`, name, country });
const song = (name: string, country = ''): Song => ({ id: name, title: 'T', artists: [artist(name)], artist: name, tj: '1', ky: '', aliases: [], country });

describe('artistCountries', () => {
  it('lists every country of a song\'s artists once, best ranked first (KR, JP, HK, TW, CN, then global in credit order)', () => {
    const of = (...countries: string[]) => artistCountries(countries.map((country, i) => artist(`x${i}`, country)));
    expect(of('JP', 'KR')).toEqual(['KR', 'JP']);
    expect(of('TW', 'JP')).toEqual(['JP', 'TW']);
    expect(of('TW', 'HK')).toEqual(['HK', 'TW']);
    expect(of('CN', 'TW')).toEqual(['TW', 'CN']);
    expect(of('US', 'CN')).toEqual(['CN', 'US']);
    expect(of('US', 'GB')).toEqual(['US', 'GB']);
    expect(of('GB', 'US')).toEqual(['GB', 'US']);
    expect(of('TW', 'TW')).toEqual(['TW']);
  });
  it('skips artists with no country', () => {
    expect(artistCountries([artist('a'), artist('b', 'KR')])).toEqual(['KR']);
    expect(artistCountries([artist('a')])).toEqual([]);
  });
});

describe('a song\'s country comes from its artists', () => {
  const artists = new Map([artist('周杰伦', 'TW'), artist('陈奕迅', 'HK'), artist('IU', 'KR'), artist('Nobody')].map((item) => [item.id, item]));
  const parse = (...lines: string[]) => parseSongs(['title,artist_ids,tj,ky,aliases,country', ...lines].join('\n'), artists).songs;
  const ids = Object.fromEntries([...artists.values()].map((item) => [item.name, item.id]));
  it('uses the song own country first, then its artists, else empty', () => {
    const songs = parse(`S,${ids.IU},1,,,`, `S,${ids.IU},2,,,JP`, `S,${ids.Nobody},3,,,`);
    expect(songs.map((item) => item.country)).toEqual(['KR', 'JP', '']);
  });
  it('shows a song with artists from two countries under both, the best ranked first', () => {
    const songs = parse(`A,${ids.周杰伦};${ids.陈奕迅},1,,,`, `B,${ids.周杰伦},2,,,`, `C,${ids.周杰伦};${ids.陈奕迅},3,,,TW`, `D,${ids.周杰伦};${ids.周杰伦},4,,,`);
    expect(songs.map((item) => item.country)).toEqual(['HK', 'TW', 'TW', 'TW']);
    expect(songs[0].otherCountries).toEqual(['TW']);
    expect(songs[1].otherCountries).toBeUndefined();
    expect(songs[2].otherCountries).toBeUndefined();
    expect(songs[0].artist).toBe('周杰伦, 陈奕迅');
    expect(onlyCountry(songs, 'HK').map((item) => item.title)).toEqual(['A']);
    expect(onlyCountry(songs, 'TW').length).toBe(4);
    expect(inCountry(songs[0], 'JP')).toBe(false);
  });
});

describe('choices', () => {
  it('puts the five named countries under their own entry and the rest under other', () => {
    expect(choiceOf('HK')).toBe('HK');
    expect(choiceOf('US')).toBe('other');
    expect(choiceOf('')).toBe('');
  });

  it('keeps every song for all, and only matching songs for a country', () => {
    const songs = [song('a', 'KR'), song('b', 'TW'), song('c', 'US'), song('d')];
    expect(onlyCountry(songs, 'all')).toBe(songs);
    expect(onlyCountry(songs, 'TW').map((item) => item.artist)).toEqual(['b']);
    expect(onlyCountry(songs, 'other').map((item) => item.artist)).toEqual(['c']);
    expect(inCountry(songs[3], 'all')).toBe(true);
    expect(inCountry(songs[3], 'KR')).toBe(false);
  });

  it('names every choice', () => {
    for (const choice of COUNTRY_CHOICES) expect(COUNTRY_NAME[choice]).toBeTruthy();
  });
});
