// The per-character table of Chinese readings (data/hanzi-readings.tsv) and the part of it one song list needs.
// This runs when the site is built, not in the browser: the app receives only the characters its songs use.

import type { Readings } from './han';

const HAN_CHARS = /[㐀-䶿一-鿿豈-﫿]/g;

/** Parses the table: one character per line, then Mandarin, Cantonese, Korean reading, Simplified, Traditional (tab separated). */
export function parseReadingsTable(tsv: string): Readings {
  const table: Record<string, [string, string, string, string, string]> = {};
  for (const line of tsv.split('\n')) {
    if (line === '') continue;
    const [char, mandarin = '', cantonese = '', hangul = '', simplified = '', traditional = ''] = line.split('\t');
    table[char] = [mandarin, cantonese, hangul, simplified, traditional];
  }
  return table;
}

/** The table rows for every Chinese character in `text` (the song list). */
export function pickReadings(table: Readings, text: string): Readings {
  const picked: Record<string, Readings[string]> = {};
  for (const char of new Set(text.match(HAN_CHARS))) {
    const reading = table[char];
    if (reading) picked[char] = reading;
  }
  return picked;
}
