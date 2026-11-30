// Which country a song is from. The country comes from data, never from a guess in the app:
// data/artists.csv (artist,country) sets it for every song of an artist, and the optional `country`
// column in data/songs.csv overrides it for one song.

import { CsvError, parseCsv } from './csv';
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

export const ARTIST_COLUMNS = ['artist', 'country'] as const;

/** Artist names match ignoring case and width, like song ids. */
export function artistKey(artist: string): string {
  return artist.normalize('NFKC').toLowerCase();
}

export interface ArtistCountries {
  /** Artist key (see `artistKey`) -> country code. */
  countries: Map<string, string>;
  errors: string[];
}

/** Reads data/artists.csv. Rows with mistakes are left out and described in `errors`, with their line number. */
export function parseArtists(text: string): ArtistCountries {
  const countries = new Map<string, string>();
  const errors: string[] = [];
  let file;
  try {
    file = parseCsv(text);
  } catch (error) {
    return { countries, errors: [(error as CsvError).message] };
  }
  const [header, ...rows] = file.rows;
  const expected = ARTIST_COLUMNS.join(',');
  if (!header || header.fields.join(',').toLowerCase() !== expected) {
    return { countries, errors: [`The first row must be the header: ${expected}`] };
  }
  const seen = new Map<string, number>();
  for (const { line, fields } of rows) {
    if (fields.length !== ARTIST_COLUMNS.length) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected ${ARTIST_COLUMNS.length}. Put an artist with a comma in "double quotes".`);
      continue;
    }
    const [artist, country] = fields;
    const key = artistKey(artist);
    const before = errors.length;
    if (!artist) errors.push(`Line ${line}: artist is empty.`);
    if (!COUNTRY_PATTERN.test(country)) errors.push(`Line ${line}: country "${country}" must be two capital letters, like KR or JP.`);
    const twin = seen.get(key);
    if (artist && twin) errors.push(`Line ${line}: ${artist} is already on line ${twin}.`);
    if (errors.length > before) continue;
    seen.set(key, line);
    countries.set(key, country);
  }
  return { countries, errors };
}

/** A featured artist written in brackets, `A(Feat. B)`, `A(With B)`, `A(Duet With B)`: the artist inside counts as a member of the credit. */
const FEATURED_IN_BRACKETS = /\(\s*(?:duet\s+with|feat\.?|ft\.?|with)\s*([^)]*)\)/gi;

/** Splits a credit such as "A,B", "A & B", "A feat. B", "A(Feat. B)" or "A / B" into its artists. A name with no separator gives itself. */
export function artistMembers(artist: string): string[] {
  return artist
    .replace(FEATURED_IN_BRACKETS, ',$1')
    .split(/\s*(?:[,，、;/&]|\s(?:feat\.?|ft\.?|with|x)\s)\s*/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** Which country wins when the artists of one credit come from different countries (owner's ranking). Any other country is "global" and ranks last. */
export const COUNTRY_RANK: readonly string[] = ['KR', 'JP', 'HK', 'TW', 'CN'];

const rankOf = (country: string): number => {
  const at = COUNTRY_RANK.indexOf(country);
  return at < 0 ? COUNTRY_RANK.length : at;
};

/** The country of a credit: the artist's own entry, else, for a credit of several artists, the country they share; when they
 * differ the best ranked wins (`COUNTRY_RANK`), and among global countries the first artist listed. Unknown artists are skipped. */
export function creditCountry(artist: string, countries: Map<string, string>): string {
  const own = countries.get(artistKey(artist));
  if (own) return own;
  let best = '';
  for (const member of artistMembers(artist)) {
    const country = countries.get(artistKey(member));
    if (country && (best === '' || rankOf(country) < rankOf(best))) best = country;
  }
  return best;
}

/** Sets each song's country: its own value if the song has one, else its artist's (or its artists' shared one), else empty. Changes the songs in place. */
export function assignCountries(songs: Song[], countries: Map<string, string>): void {
  for (const song of songs) {
    if (!song.country) song.country = creditCountry(song.artist, countries);
  }
}

/** The button entry a country code belongs to: the five with their own entry, otherwise `other`. Empty (unknown) stays empty. */
export function choiceOf(country: string): CountryChoice | '' {
  if (country === '') return '';
  return (COUNTRY_CHOICES as readonly string[]).includes(country) && country !== 'all' && country !== 'other' ? (country as CountryChoice) : 'other';
}

/** True when the song belongs under the choice. `all` keeps everything, including songs with no known country. */
export function inCountry(song: Song, choice: CountryChoice): boolean {
  return choice === 'all' || choiceOf(song.country) === choice;
}

export function onlyCountry(songs: Song[], choice: CountryChoice): Song[] {
  return choice === 'all' ? songs : songs.filter((song) => inCountry(song, choice));
}
