// Artist aliases: B2ST, BEAST, 비스트 and Highlight are one group, so a search for any of them finds them all.
// data/aliases.csv has one line per artist: names,related. `names` are the different ways to write the same artist.
// `related` are members, units or sub-artists: searching the group finds them too, but not the other way round.

import { CsvError, parseCsv } from './csv';
import { normalize } from './songlist';

export const ALIAS_COLUMNS = ['names', 'related'] as const;

/** A related name is looked for inside artist names only, so a one-letter member (진) would match half the list. */
export const MIN_RELATED_LENGTH = 2;

export interface AliasGroup {
  /** Every way the artist is written. */
  names: string[];
  /** Members and the like. */
  related: string[];
}

/** Normalized name -> its groups. A name may be in several groups (plain `Lisa` is LiSA and also BLACKPINK's Lisa): aliases are
 * search hints, not identity keys. */
export type Aliases = ReadonlyMap<string, readonly AliasGroup[]>;

/** What a search looks for besides the typed words. `names` are searched everywhere, like the typed words, and score the same.
 * `related` are searched in the artist only, and rank below the artist's own songs. */
export interface Expansion {
  names: string[];
  related: string[];
}

export interface ParsedAliases {
  aliases: Aliases;
  errors: string[];
}

function split(field: string | undefined): string[] {
  return (field ?? '').split(';').map((name) => name.trim()).filter(Boolean);
}

/** Reads data/aliases.csv. Lines with mistakes are left out and described in `errors`, with their line number. */
export function parseAliases(text: string): ParsedAliases {
  const aliases = new Map<string, AliasGroup[]>();
  const errors: string[] = [];
  let file;
  try {
    file = parseCsv(text);
  } catch (error) {
    return { aliases, errors: [(error as CsvError).message] };
  }
  const [header, ...rows] = file.rows;
  const expected = ALIAS_COLUMNS.join(',');
  const heading = header?.fields.join(',').toLowerCase();
  if (heading !== expected && heading !== ALIAS_COLUMNS[0]) {
    return { aliases, errors: [`The first row must be the header: ${expected}`] };
  }
  for (const { line, fields } of rows) {
    if (fields.length > ALIAS_COLUMNS.length) {
      errors.push(`Line ${line}: has ${fields.length} fields, expected at most ${ALIAS_COLUMNS.length}. Split names and related with ; (a semicolon).`);
      continue;
    }
    const names = [...new Map(split(fields[0]).map((name) => [normalize(name), name])).entries()].filter(([key]) => key !== '');
    const related = split(fields[1]);
    const before = errors.length;
    if (names.length === 0) errors.push(`Line ${line}: names is empty.`);
    else if (names.length === 1 && related.length === 0) errors.push(`Line ${line}: "${names[0][1]}" needs a second name or some related artists.`);
    for (const name of related) {
      if (normalize(name).length < MIN_RELATED_LENGTH) errors.push(`Line ${line}: related "${name}" is too short to look for. Use at least ${MIN_RELATED_LENGTH} letters.`);
    }
    if (errors.length > before) continue;
    const group = { names: names.map(([, name]) => name), related };
    for (const [key] of names) aliases.set(key, [...(aliases.get(key) ?? []), group]);
  }
  return { aliases, errors };
}

/** Reads the file for the app, quickly and without checks (the test `data/aliases.csv has no mistakes` made them in CI).
 * A broken file gives no aliases, so search still works. */
export function loadAliases(text: string): Aliases {
  const { aliases, errors } = parseAliases(text);
  return errors.length === 0 ? aliases : new Map();
}

/** Other things to look for when the query is an alias: the whole query (spaces do not matter, `girls generation`),
 * or else the first word of it that is one (`b2st you`). Each name is the same query with that part swapped for another name.
 * Nothing when the query holds no alias. */
export function expandQuery(aliases: Aliases | undefined, query: string): Expansion | undefined {
  if (!aliases || aliases.size === 0) return undefined;
  const words = query.split(/\s+/).filter(Boolean);
  const wanted = normalize(query);
  const whole = aliases.get(wanted);
  const at = whole ? -1 : words.findIndex((word) => aliases.has(normalize(word)));
  const groups = whole ?? (at >= 0 ? aliases.get(normalize(words[at])) : undefined);
  if (!groups) return undefined;
  const swap = (name: string): string => (whole ? name : words.map((word, i) => (i === at ? name : word)).join(' '));
  const own = whole ? wanted : normalize(words[at]);
  const unique = (names: string[]): string[] => [...new Map(names.map((name) => [normalize(name), name])).values()];
  return {
    names: unique(groups.flatMap((group) => group.names)).filter((name) => normalize(name) !== own).map(swap),
    // A member is looked for on its own, so only a query that is just the alias brings the members.
    related: whole ? unique(groups.flatMap((group) => group.related)) : [],
  };
}
