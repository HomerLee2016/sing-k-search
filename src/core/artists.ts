// The artist list, data/artists.csv: one row per artist with an id and a country. Songs point at artists by id
// (the `artist_ids` column of data/songs.csv), so a song can have several artists, each with its own country.

import { CsvError, parseCsv, parseCsvLine } from './csv';
import { COUNTRY_PATTERN } from './countries';

export const ARTIST_COLUMNS = ['artist_id', 'artist', 'country'] as const;

/** An artist id is `A` and at least five digits (`A00012`). Ids never change, so a rename or a merge keeps the songs linked. */
export const ARTIST_ID_PATTERN = /^A\d{5,}$/;

export interface Artist {
  id: string;
  /** The name shown and searched. */
  name: string;
  /** Two-letter country code, or empty when unknown (shown only under All countries). */
  country: string;
}

export interface ArtistList {
  /** Artist id -> artist. */
  artists: Map<string, Artist>;
  errors: string[];
}

/** Artist names match ignoring case and width: two rows with the same key would be one artist twice. */
export function artistKey(artist: string): string {
  return artist.normalize('NFKC').toLowerCase();
}

/** Reads data/artists.csv. Rows with mistakes are left out and described in `errors`, with their line number. */
export function parseArtists(text: string): ArtistList {
  const artists = new Map<string, Artist>();
  const errors: string[] = [];
  let file;
  try {
    file = parseCsv(text);
  } catch (error) {
    return { artists, errors: [(error as CsvError).message] };
  }
  const [header, ...rows] = file.rows;
  const expected = ARTIST_COLUMNS.join(',');
  if (!header || header.fields.join(',').toLowerCase() !== expected) {
    return { artists, errors: [`The first row must be the header: ${expected}`] };
  }
  const ids = new Map<string, number>();
  const names = new Map<string, number>();
  for (const { line, fields } of rows) {
    if (fields.length !== ARTIST_COLUMNS.length) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected ${ARTIST_COLUMNS.length}. Put an artist with a comma in "double quotes".`);
      continue;
    }
    const [id, name, country] = fields;
    const before = errors.length;
    if (!ARTIST_ID_PATTERN.test(id)) errors.push(`Line ${line}: artist_id "${id}" must be A and five or more digits, like A00012.`);
    if (!name) errors.push(`Line ${line}: artist is empty.`);
    if (country && !COUNTRY_PATTERN.test(country)) errors.push(`Line ${line}: country "${country}" must be two capital letters, like KR or JP, or empty.`);
    const sameId = ids.get(id);
    if (sameId) errors.push(`Line ${line}: ${id} is already on line ${sameId}.`);
    const sameName = names.get(artistKey(name));
    if (name && sameName) errors.push(`Line ${line}: ${name} is already on line ${sameName}. Two artists with the same name need different spellings.`);
    if (errors.length > before) continue;
    ids.set(id, line);
    names.set(artistKey(name), line);
    artists.set(id, { id, name, country });
  }
  return { artists, errors };
}

/** Reads the file for the app, quickly and without checks (the test `data/artists.csv has no mistakes` made them in CI).
 * A file it cannot read gives no artists, so the app shows the load error rather than songs with no artist. */
export function loadArtists(text: string): Map<string, Artist> {
  const artists = new Map<string, Artist>();
  let sawHeader = false;
  try {
    for (const raw of text.replace(/^﻿/, '').split('\n')) {
      const line = raw.trim();
      if (line === '' || /^#(\s|$)/.test(line)) continue;
      if (!sawHeader) {
        sawHeader = true;
        continue;
      }
      const [id = '', name = '', country = ''] = line.includes('"') ? parseCsvLine(line, 0) : line.split(',').map((field) => field.trim());
      artists.set(id, { id, name, country });
    }
  } catch {
    return parseArtists(text).artists;
  }
  return artists;
}
