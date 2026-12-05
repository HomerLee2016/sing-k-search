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

export const ARTIST_COLUMNS = ['artist', 'country', 'id'] as const;

/** An artist id is `A` and six digits, never reused or reassigned. The `id` column may be left out of the header (older files). */
export const ARTIST_ID_PATTERN = /^A\d{6}$/;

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
  const columns = header?.fields.join(',').toLowerCase();
  const withId = columns === ARTIST_COLUMNS.join(',');
  if (!withId && columns !== 'artist,country') {
    return { countries, errors: [`The first row must be the header: ${ARTIST_COLUMNS.join(',')}`] };
  }
  const width = withId ? 3 : 2;
  const seen = new Map<string, number>();
  const seenIds = new Map<string, number>();
  for (const { line, fields } of rows) {
    if (fields.length !== width) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected ${width}. Put an artist with a comma in "double quotes".`);
      continue;
    }
    const [artist, country, id = ''] = fields;
    const key = artistKey(artist);
    const before = errors.length;
    if (!artist) errors.push(`Line ${line}: artist is empty.`);
    if (!COUNTRY_PATTERN.test(country)) errors.push(`Line ${line}: country "${country}" must be two capital letters, like KR or JP.`);
    const twin = seen.get(key);
    if (artist && twin) errors.push(`Line ${line}: ${artist} is already on line ${twin}.`);
    if (withId) {
      if (!ARTIST_ID_PATTERN.test(id)) errors.push(`Line ${line}: id "${id}" must be A and six digits, like A000001.`);
      const same = seenIds.get(id);
      if (same) errors.push(`Line ${line}: id ${id} is already on line ${same}.`);
    }
    if (errors.length > before) continue;
    seen.set(key, line);
    if (withId) seenIds.set(id, line);
    countries.set(key, country);
  }
  return { countries, errors };
}

/** A featured artist written in brackets, `A(Feat. B)`, `A(With B)`, `A(Duet With B)`: the artist inside counts as a member of the credit. */
const FEATURED_IN_BRACKETS = /\(\s*(?:duet\s+with|feat\.?|ft\.?|with)\s*([^)]*)\)/gi;

/** A dot between Chinese-script names, `林俊杰.蔡卓妍`, joins two artists. Dots inside Latin names (`S.E.S`, `Dr.Dre`) stay. */
const HAN_DOT = /(?<=\p{Script=Han})\.|\.(?=\p{Script=Han})/gu;

/** Splits a credit such as "A,B", "A & B", "A feat. B", "A(Feat. B)", "A / B" or "林俊杰.蔡卓妍" into its artists. A name with no separator gives itself. */
export function artistMembers(artist: string): string[] {
  return artist
    .replace(FEATURED_IN_BRACKETS, ',$1')
    .replace(HAN_DOT, ',')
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

/** The countries of a credit, best ranked first (`COUNTRY_RANK`; among global countries the first artist listed). The artist's own entry
 * counts alone; for a credit of several artists it is every country of its members, each once. Unknown artists are skipped. */
export function creditCountries(artist: string, countries: Map<string, string>): string[] {
  const own = countries.get(artistKey(artist));
  if (own) return [own];
  const found: string[] = [];
  for (const member of artistMembers(artist)) {
    const country = countries.get(artistKey(member));
    if (country && !found.includes(country)) found.push(country);
  }
  return found.sort((a, b) => rankOf(a) - rankOf(b));
}

/** The main country of a credit: the first of `creditCountries`, or empty when none is known. */
export function creditCountry(artist: string, countries: Map<string, string>): string {
  return creditCountries(artist, countries)[0] ?? '';
}

/** Sets each song's country: its own value if the song has one, else its artist's (or its artists': the best ranked is `country`,
 * the rest go to `otherCountries` so the song shows under each of their flags), else empty. Changes the songs in place. */
export function assignCountries(songs: Song[], countries: Map<string, string>): void {
  for (const song of songs) {
    if (song.country) continue;
    const [main = '', ...others] = creditCountries(song.artist, countries);
    song.country = main;
    if (others.length) song.otherCountries = others;
  }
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
