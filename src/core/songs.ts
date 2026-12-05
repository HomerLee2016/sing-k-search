// Turns data/songs.csv into songs, and lists every mistake with its line number
// so a hand edit that breaks the file fails CI with a clear message.

import { artistCountries, COUNTRY_PATTERN } from './countries';
import type { Artist } from './artists';
import { CsvError, parseCsv, parseCsvLine } from './csv';

export type Machine = 'tj' | 'ky';
export const MACHINES: readonly Machine[] = ['tj', 'ky'];
export const MACHINE_LABEL: Record<Machine, string> = { tj: 'TJ', ky: 'KY' };
export const MACHINE_NAME: Record<Machine, string> = { tj: 'TJ 태진', ky: 'KY 금영' };

/** Column names, in the order the header row must list them. The `country` column after them is optional. */
export const COLUMNS = ['title', 'artist_ids', 'tj', 'ky', 'aliases', 'country'] as const;
const REQUIRED_COLUMNS = COLUMNS.length - 1;

/** Song numbers are digits only, at most this long. */
export const MAX_CODE_DIGITS = 7;

export interface Song {
  /** Stable id: `TJ007000`, or `KY012345` when the song has no TJ number (see `songId`). */
  id: string;
  title: string;
  /** The song's artists, in credit order (from the `artist_ids` column). At least one. */
  artists: Artist[];
  /** The artists' names joined with ", ": what the rows show and search reads. */
  artist: string;
  tj: string;
  ky: string;
  /** Extra search words: English title, nickname, romanization. */
  aliases: string[];
  /** Two-letter country code, from the song's own `country` column or its artists (see countries.ts). Empty when unknown. */
  country: string;
  /** More countries when a song has several artists from different countries (the song shows under each flag). Unset for most songs; unset when the song has its own `country`. */
  otherCountries?: string[];
}

export interface SongList {
  songs: Song[];
  /** Text of a "# notice: ..." comment, shown at the top of the app. */
  notice: string;
  errors: string[];
}

/** Digits in an id's number part. Song numbers have five, so six leaves room to grow; a longer number is kept whole. */
export const ID_DIGITS = 6;

/** The id a number gives on one machine: `TJ007000`, `KY012345`. */
export function machineId(machine: Machine, number: string): string {
  return `${MACHINE_LABEL[machine]}${number.padStart(ID_DIGITS, '0')}`;
}

/** A song's id is its TJ number, or its KY number when it has no TJ. Numbers never change when a title or an artist
 * name is tidied. A TJ number added later changes the id; `createIdResolver` (song-ids.ts) maps the old one across. */
export function songId(tj: string, ky: string): string {
  return tj ? machineId('tj', tj) : machineId('ky', ky);
}

/** Title + artist, the way ids were before they were numbers. Only used to read old saves. The same title + artist may appear on several rows (different codes), so it is not unique. */
export function legacySongId(title: string, artist: string): string {
  return `${title}\u0000${artist}`.normalize('NFKC').toLowerCase();
}

/** Separates the ids in the `artist_ids` column. */
const ID_SEPARATOR = ';';

function splitIds(value: string): string[] {
  return value.split(ID_SEPARATOR).map((id) => id.trim()).filter(Boolean);
}

/** The country fields of a song from its own column or its artists: `country` is the main one. */
function countriesOf(country: string, artists: Artist[]): Pick<Song, 'country' | 'otherCountries'> {
  if (country) return { country };
  const [main = '', ...others] = artistCountries(artists);
  return others.length ? { country: main, otherCountries: others } : { country: main };
}

const CODE_PATTERN = new RegExp(`^\\d{1,${MAX_CODE_DIGITS}}$`);

function checkCode(code: string, column: Machine, line: number, errors: string[]): void {
  if (code !== '' && !CODE_PATTERN.test(code)) {
    errors.push(`Line ${line}: ${column} "${code}" must be digits only (up to ${MAX_CODE_DIGITS}).`);
  }
}

/** Parses the file; `artists` is the artist list (data/artists.csv) the ids point at. Rows with mistakes are left out and described in `errors`. */
export function parseSongs(text: string, artists: ReadonlyMap<string, Artist>): SongList {
  const errors: string[] = [];
  let file;
  try {
    file = parseCsv(text);
  } catch (error) {
    return { songs: [], notice: '', errors: [(error as CsvError).message] };
  }
  const notice =
    file.comments
      .find((comment) => /^notice:/i.test(comment))
      ?.replace(/^notice:/i, '')
      .trim() ?? '';
  const [header, ...rows] = file.rows;
  const expected = COLUMNS.slice(0, REQUIRED_COLUMNS).join(',');
  const heading = header?.fields.join(',').toLowerCase();
  if (heading !== expected && heading !== COLUMNS.join(',')) {
    return { songs: [], notice, errors: [`The first row must be the header: ${expected} (and optionally ,country)`] };
  }

  const songs: Song[] = [];
  const seenCodes: Record<Machine, Map<string, number>> = { tj: new Map(), ky: new Map() };

  for (const { line, fields } of rows) {
    if (fields.length > COLUMNS.length) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected at most ${COLUMNS.length}. Put a title with a comma in "double quotes".`);
      continue;
    }
    const [title = '', artistIds = '', tj = '', ky = '', aliases = '', country = ''] = fields;
    const before = errors.length;
    if (!title) errors.push(`Line ${line}: title is empty.`);
    const credit: Artist[] = [];
    if (splitIds(artistIds).length === 0) errors.push(`Line ${line}: artist_ids is empty.`);
    for (const id of splitIds(artistIds)) {
      const artist = artists.get(id);
      if (artist) credit.push(artist);
      else errors.push(`Line ${line}: artist ${id} is not in data/artists.csv.`);
    }
    if (!tj && !ky) errors.push(`Line ${line}: needs a tj or ky number.`);
    checkCode(tj, 'tj', line, errors);
    checkCode(ky, 'ky', line, errors);
    if (country && !COUNTRY_PATTERN.test(country)) errors.push(`Line ${line}: country "${country}" must be two capital letters, like KR or JP.`);
    for (const machine of MACHINES) {
      const code = machine === 'tj' ? tj : ky;
      const other = seenCodes[machine].get(code);
      if (code && other) errors.push(`Line ${line}: ${machine} ${code} is already used on line ${other}.`);
    }
    if (errors.length > before) continue;

    if (tj) seenCodes.tj.set(tj, line);
    if (ky) seenCodes.ky.set(ky, line);
    songs.push({
      id: songId(tj, ky),
      title,
      artists: credit,
      artist: credit.map((artist) => artist.name).join(', '),
      tj,
      ky,
      aliases: aliases
        .split(';')
        .map((alias) => alias.trim())
        .filter(Boolean),
      ...countriesOf(country, credit),
    });
  }
  return { songs, notice, errors };
}

/** Stops the fast reader at an artist id it does not know, so `parseSongs` reports the line. */
function fail(id: string): never {
  throw new Error(`unknown artist ${id}`);
}

/** Reads the song file for the app, quickly: no checks (the test `data/songs.csv has no mistakes` already made them in CI).
 * Gives the same songs as `parseSongs` for a file without mistakes. A file it cannot read goes to `parseSongs` for the messages. */
export function loadSongs(text: string, artists: ReadonlyMap<string, Artist>): SongList {
  const songs: Song[] = [];
  let notice = '';
  let sawHeader = false;
  try {
    for (const raw of text.replace(/^\uFEFF/, '').split('\n')) {
      const line = raw.trim();
      if (line === '') continue;
      if (/^#(\s|$)/.test(line)) {
        const comment = line.slice(1).trim();
        if (!notice && /^notice:/i.test(comment)) notice = comment.replace(/^notice:/i, '').trim();
        continue;
      }
      if (!sawHeader) {
        sawHeader = true;
        continue;
      }
      const fields = line.includes('"') ? parseCsvLine(line, 0) : line.split(',').map((field) => field.trim());
      const [title = '', artistIds = '', tj = '', ky = '', aliases = '', country = ''] = fields;
      const credit = splitIds(artistIds).map((id) => artists.get(id) ?? fail(id));
      if (credit.length === 0) fail('');
      songs.push({
        id: songId(tj, ky),
        title,
        artists: credit,
        artist: credit.map((artist) => artist.name).join(', '),
        tj,
        ky,
        aliases: aliases === '' ? [] : aliases.split(';').map((alias) => alias.trim()).filter(Boolean),
        ...countriesOf(country, credit),
      });
    }
  } catch {
    return parseSongs(text, artists);
  }
  return { songs, notice, errors: [] };
}
