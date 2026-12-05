// Gives the search code `import readings from 'virtual:song-readings'`: the Chinese readings of the characters
// that the song list and the artist list use, cut from data/hanzi-readings.tsv when the site is built.

import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { parseReadingsTable, pickReadings } from '../src/core/readings.ts';

const ID = 'virtual:song-readings';

export function songReadings(songsPath: string, artistsPath: string, tablePath = 'data/hanzi-readings.tsv'): Plugin {
  return {
    name: 'song-readings',
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load(id) {
      if (id !== `\0${ID}`) return undefined;
      this.addWatchFile(songsPath);
      this.addWatchFile(artistsPath);
      this.addWatchFile(tablePath);
      const picked = pickReadings(parseReadingsTable(readFileSync(tablePath, 'utf8')), `${readFileSync(songsPath, 'utf8')}\n${readFileSync(artistsPath, 'utf8')}`);
      return `export default ${JSON.stringify(picked)};`;
    },
  };
}
