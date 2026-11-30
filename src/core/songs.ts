// Turns data/songs.csv into songs, and lists every mistake with its line number
// so a hand edit that breaks the file fails CI with a clear message.

import { COUNTRY_PATTERN } from './countries';
import { CsvError, parseCsv, parseCsvLine } from './csv';

export type Machine = 'tj' | 'ky';
export const MACHINES: readonly Machine[] = ['tj', 'ky'];
export const MACHINE_LABEL: Record<Machine, string> = { tj: 'TJ', ky: 'KY' };
export const MACHINE_NAME: Record<Machine, string> = { tj: 'TJ 태진', ky: 'KY 금영' };

/** Column names, in the order the header row must list them. The `country` column after them is optional. */
export const COLUMNS = ['title', 'artist', 'tj', 'ky', 'aliases', 'country'] as const;
const REQUIRED_COLUMNS = COLUMNS.length - 1;

/** Song numbers are digits only, at most this long. */
export const MAX_CODE_DIGITS = 7;

export interface Song {
  /** Stable id: `TJ007000`, or `KY012345` when the song has no TJ number (see `songId`). */
  id: string;
  title: string;
  artist: string;
  tj: string;
  ky: string;
  /** Extra search words: English title, nickname, romanization. */
  aliases: string[];
  /** Two-letter country code, from the song's own `country` column or its artist (see countries.ts). Empty when unknown. */
  country: string;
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

/** Title + artist, the way ids were before they were numbers. Only used to spot a repeated row and to read old saves. */
export function legacySongId(title: string, artist: string): string {
  return `${title}\u0000${artist}`.normalize('NFKC').toLowerCase();
}

const CODE_PATTERN = new RegExp(`^\\d{1,${MAX_CODE_DIGITS}}$`);

function checkCode(code: string, column: Machine, line: number, errors: string[]): void {
  if (code !== '' && !CODE_PATTERN.test(code)) {
    errors.push(`Line ${line}: ${column} "${code}" must be digits only (up to ${MAX_CODE_DIGITS}).`);
  }
}

/** Parses the file. Rows with mistakes are left out and described in `errors`. */
export function parseSongs(text: string): SongList {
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
  const seenIds = new Map<string, number>();
  const seenCodes: Record<Machine, Map<string, number>> = { tj: new Map(), ky: new Map() };

  for (const { line, fields } of rows) {
    if (fields.length > COLUMNS.length) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected at most ${COLUMNS.length}. Put a title with a comma in "double quotes".`);
      continue;
    }
    const [title = '', artist = '', tj = '', ky = '', aliases = '', country = ''] = fields;
    const before = errors.length;
    if (!title) errors.push(`Line ${line}: title is empty.`);
    if (!artist) errors.push(`Line ${line}: artist is empty.`);
    if (!tj && !ky) errors.push(`Line ${line}: needs a tj or ky number.`);
    checkCode(tj, 'tj', line, errors);
    checkCode(ky, 'ky', line, errors);
    if (country && !COUNTRY_PATTERN.test(country)) errors.push(`Line ${line}: country "${country}" must be two capital letters, like KR or JP.`);
    const id = legacySongId(title, artist);
    const twin = seenIds.get(id);
    if (title && artist && twin) errors.push(`Line ${line}: "${title}" by ${artist} is already on line ${twin}.`);
    for (const machine of MACHINES) {
      const code = machine === 'tj' ? tj : ky;
      const other = seenCodes[machine].get(code);
      if (code && other) errors.push(`Line ${line}: ${machine} ${code} is already used on line ${other}.`);
    }
    if (errors.length > before) continue;

    seenIds.set(id, line);
    if (tj) seenCodes.tj.set(tj, line);
    if (ky) seenCodes.ky.set(ky, line);
    songs.push({
      id: songId(tj, ky),
      title,
      artist,
      tj,
      ky,
      aliases: aliases
        .split(';')
        .map((alias) => alias.trim())
        .filter(Boolean),
      country,
    });
  }
  return { songs, notice, errors };
}

/** Reads the song file for the app, quickly: no checks (the test `data/songs.csv has no mistakes` already made them in CI).
 * Gives the same songs as `parseSongs` for a file without mistakes. A file it cannot read goes to `parseSongs` for the messages. */
export function loadSongs(text: string): SongList {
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
      const [title = '', artist = '', tj = '', ky = '', aliases = '', country = ''] = fields;
      songs.push({ id: songId(tj, ky), title, artist, tj, ky, aliases: aliases === '' ? [] : aliases.split(';').map((alias) => alias.trim()).filter(Boolean), country });
    }
  } catch {
    return parseSongs(text);
  }
  return { songs, notice, errors: [] };
}
