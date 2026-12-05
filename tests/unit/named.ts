// Test helper: reads a song list written the old, easy way (an artist's NAME in the second column) by giving each distinct
// name an artist id, so a test can say `title,BTS,1,,` instead of making an artists file. One cell is one artist (no splitting).

import { artistKey, type Artist } from '../../src/core/artists';
import { parseCsvLine } from '../../src/core/csv';
import { loadSongs, parseSongs, type SongList } from '../../src/core/songs';

export function named(text: string, countries: Record<string, string> = {}): { text: string; artists: Map<string, Artist> } {
  const artists = new Map<string, Artist>();
  const byName = new Map<string, Artist>();
  let sawHeader = false;
  const lines = text.split('\n').map((raw) => {
    const line = raw.trim();
    if (line === '' || /^#(\s|$)/.test(line)) return raw;
    if (!sawHeader) {
      sawHeader = true;
      return raw.replace(/^(title,)artist(,)/i, '$1artist_ids$2');
    }
    let fields: string[];
    try {
      fields = parseCsvLine(line, 0);
    } catch {
      return raw;
    }
    const name = fields[1] ?? '';
    if (name === '') return raw;
    let artist = byName.get(artistKey(name));
    if (!artist) {
      artist = { id: `A${String(artists.size + 1).padStart(6, '0')}`, name, country: countries[name] ?? '' };
      byName.set(artistKey(name), artist);
      artists.set(artist.id, artist);
    }
    fields[1] = artist.id;
    return fields.map((field) => (/[",]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field)).join(',');
  });
  return { text: lines.join('\n'), artists };
}

export const parseNamed = (text: string, countries?: Record<string, string>): SongList => {
  const { text: converted, artists } = named(text, countries);
  return parseSongs(converted, artists);
};

export const loadNamed = (text: string, countries?: Record<string, string>): SongList => {
  const { text: converted, artists } = named(text, countries);
  return loadSongs(converted, artists);
};
