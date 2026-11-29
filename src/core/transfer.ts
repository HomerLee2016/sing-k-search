// Export and import of Saved songs. Pure logic: the UI only reads files and draws the result.
//
// The export file is JSON: { app, version, machine, songs: [{ number, title, artist }] }.
// Title and artist are only for people reading the file. Import matches by number on one machine against
// the song list, so nothing in a file can add text to the app, and a number can never add a song we do not know.
// Import only ever adds songs: it never removes or reorders what is already saved.

import { MAX_CODE_DIGITS, MACHINES, type Machine, type Song } from './songs';

export const EXPORT_APP = 'sing-k';
export const EXPORT_VERSION = 1;
/** Largest text an import reads (about 20,000 songs), so a wrong file cannot freeze the phone. */
export const MAX_IMPORT_CHARS = 2_000_000;
export const MAX_IMPORT_ENTRIES = 20_000;
export const TOO_BIG = 'That is too big to read.';

export interface ExportFile {
  app: typeof EXPORT_APP;
  version: typeof EXPORT_VERSION;
  machine: Machine;
  songs: { number: string; title: string; artist: string }[];
}

export interface ExportResult {
  file: ExportFile;
  /** The file as text, ready to save. */
  json: string;
  /** Just the numbers, in saved order. */
  numbers: string[];
  /** Saved songs left out because they have no number on this machine. */
  omitted: number;
}

/** Builds both export formats from the saved songs (in saved order). */
export function buildExport(saved: readonly Song[], machine: Machine): ExportResult {
  const songs = saved.filter((song) => song[machine] !== '').map((song) => ({ number: song[machine], title: song.title, artist: song.artist }));
  const file: ExportFile = { app: EXPORT_APP, version: EXPORT_VERSION, machine, songs };
  return { file, json: JSON.stringify(file, null, 2), numbers: songs.map((song) => song.number), omitted: saved.length - songs.length };
}

export function exportFileName(machine: Machine): string {
  return `sing-k-saved-${machine}.json`;
}

export type ParsedImport =
  | { ok: true; /** Set when the file names its machine. */ machine?: Machine; numbers: string[]; /** Entries that were not a usable number. */ invalid: number }
  | { ok: false; error: string };

const NUMBER = new RegExp(`^\\d{1,${MAX_CODE_DIGITS}}$`);

function tooBig(text: string): ParsedImport | undefined {
  return text.length > MAX_IMPORT_CHARS ? { ok: false, error: TOO_BIG } : undefined;
}

/** Reads pasted numbers: any mix of spaces, new lines, commas and semicolons between them. */
export function parseNumberList(text: string): ParsedImport {
  const big = tooBig(text);
  if (big) return big;
  const tokens = text.split(/[\s,;，、]+/).filter(Boolean);
  if (tokens.length > MAX_IMPORT_ENTRIES) return { ok: false, error: 'Too many numbers.' };
  const numbers = tokens.filter((token) => NUMBER.test(token));
  return { ok: true, numbers, invalid: tokens.length - numbers.length };
}

function asNumber(value: unknown): string | undefined {
  const text = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? String(value) : value;
  return typeof text === 'string' && NUMBER.test(text) ? text : undefined;
}

/** Reads an export file. The file is untrusted: anything unexpected is an error or counted as invalid, never used. */
export function parseExportFile(text: string): ParsedImport {
  const big = tooBig(text);
  if (big) return big;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That is not a Sing-K file.' };
  }
  const file = data as Partial<Record<keyof ExportFile, unknown>> | null;
  if (typeof file !== 'object' || file === null || file.app !== EXPORT_APP) return { ok: false, error: 'That is not a Sing-K file.' };
  if (typeof file.version !== 'number' || file.version < 1) return { ok: false, error: 'That is not a Sing-K file.' };
  if (file.version > EXPORT_VERSION) return { ok: false, error: 'That file is from a newer version of Sing-K.' };
  if (!MACHINES.includes(file.machine as Machine)) return { ok: false, error: 'The file does not say TJ or KY.' };
  if (!Array.isArray(file.songs)) return { ok: false, error: 'That is not a Sing-K file.' };
  if (file.songs.length > MAX_IMPORT_ENTRIES) return { ok: false, error: 'Too many songs.' };
  const numbers: string[] = [];
  for (const entry of file.songs as unknown[]) {
    const number = typeof entry === 'object' && entry !== null ? asNumber((entry as { number?: unknown }).number) : undefined;
    if (number) numbers.push(number);
  }
  return { ok: true, machine: file.machine as Machine, numbers, invalid: file.songs.length - numbers.length };
}

export interface ImportOutcome {
  /** The new saved list: the added songs first (in the order given), then everything that was saved before. */
  saved: string[];
  added: number;
  /** Numbers whose song was already saved (or listed twice). */
  already: number;
  /** Numbers that match no song on this machine, each once. */
  unknown: string[];
}

/** Adds the songs with these numbers on `machine`. Nothing already saved is changed, removed or reordered. */
export function importNumbers(songs: readonly Song[], saved: readonly string[], machine: Machine, numbers: readonly string[]): ImportOutcome {
  const byNumber = new Map<string, Song>();
  for (const song of songs) if (song[machine]) byNumber.set(song[machine], song);
  const have = new Set(saved);
  const fresh: string[] = [];
  const unknown = new Set<string>();
  let already = 0;
  for (const number of numbers) {
    const song = byNumber.get(number);
    if (!song) unknown.add(number);
    else if (have.has(song.id)) already += 1;
    else {
      have.add(song.id);
      fresh.push(song.id);
    }
  }
  return { saved: [...fresh, ...saved], added: fresh.length, already, unknown: [...unknown] };
}
