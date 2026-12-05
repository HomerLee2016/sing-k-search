// Which country a song is from. The country comes from data, never from a guess in the app:
// data/artists.csv (artist_id,artist,country) sets it for every song of an artist (a song with several artists shows under
// each of their countries), and the optional `country` column in data/songs.csv overrides it for one song.

import type { Artist } from './artists';
import type { Song } from './songs';

/** What the country button can pick. `all` is no filter. `other` is every country without its own entry. */
export type CountryChoice = 'all' | 'KR' | 'JP' | 'CN' | 'HK' | 'TW' | 'other';

export const COUNTRY_CHOICES: readonly CountryChoice[] = ['all', 'KR', 'JP', 'CN', 'HK', 'TW', 'other'];

export const COUNTRY_NAME: Record<CountryChoice, string> = {
  all: 'All countries',
  KR: 'Korea',
  JP: 'Japan',
  CN: 'Mainland China',
  HK: 'Hong Kong',
  TW: 'Taiwan',
  other: 'Other',
};

/** A country code is two capital letters (ISO 3166), such as KR, JP, US. */
export const COUNTRY_PATTERN = /^[A-Z]{2}$/;

/** Which country wins when the artists of one song come from different countries (owner's ranking). Any other country is "global" and ranks last. */
export const COUNTRY_RANK: readonly string[] = ['KR', 'JP', 'HK', 'TW', 'CN'];

const rankOf = (country: string): number => {
  const at = COUNTRY_RANK.indexOf(country);
  return at < 0 ? COUNTRY_RANK.length : at;
};

/** The countries of a song's artists, each once, best ranked first (`COUNTRY_RANK`; among global countries the first artist listed).
 * Artists with no country are skipped. The first one is the song's main country; the song shows under every one of them. */
export function artistCountries(artists: readonly Artist[]): string[] {
  const found: string[] = [];
  for (const artist of artists) if (artist.country && !found.includes(artist.country)) found.push(artist.country);
  return found.sort((a, b) => rankOf(a) - rankOf(b));
}

/** The button entry a country code belongs to: the five with their own entry, otherwise `other`. Empty (unknown) stays empty. */
export function choiceOf(country: string): CountryChoice | '' {
  if (country === '') return '';
  return (COUNTRY_CHOICES as readonly string[]).includes(country) && country !== 'all' && country !== 'other' ? (country as CountryChoice) : 'other';
}

/** True when the song belongs under the choice. `all` keeps everything, including songs with no known country. */
export function inCountry(song: Song, choice: CountryChoice): boolean {
  return choice === 'all' || choiceOf(song.country) === choice || (song.otherCountries?.some((country) => choiceOf(country) === choice) ?? false);
}

export function onlyCountry(songs: Song[], choice: CountryChoice): Song[] {
  return choice === 'all' ? songs : songs.filter((song) => inCountry(song, choice));
}
