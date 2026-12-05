import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { dataUpdatedDate } from './scripts/data-date.ts';
import { songReadings } from './scripts/readings-plugin.ts';

const songsPath = resolve(process.env.SONGS_CSV ?? 'data/songs.csv');
const artistsPath = resolve(process.env.ARTISTS_CSV ?? 'data/artists.csv');

export default defineConfig({
  // The Chinese readings of the characters in the song and artist lists (same list as the browser tests use, when SONGS_CSV is set).
  plugins: [songReadings(songsPath, artistsPath)],
  // The search worker is built on its own and needs the same plugin.
  worker: { format: 'es', plugins: () => [songReadings(songsPath, artistsPath)] },
  // Relative paths, so the built site works from any folder (GitHub Pages, Netlify, a phone's file server).
  base: './',
  // The day the song data last changed, shown in Settings (scripts/data-date.ts).
  define: { __DATA_UPDATED__: JSON.stringify(dataUpdatedDate()) },
  // assetsInlineLimit 0: data/songs.csv always stays its own file (never a data: URL inside the code), even when it is small.
  build: { target: 'es2022', assetsInlineLimit: 0 },
  // Browser tests build with a small fixed song list (SONGS_CSV), so they do not change when data/songs.csv grows.
  resolve: {
    alias: [
      ...(process.env.SONGS_CSV ? [{ find: /^.*data\/songs\.csv\?url$/, replacement: `${resolve(process.env.SONGS_CSV)}?url` }] : []),
      ...(process.env.ALIASES_CSV ? [{ find: /^.*data\/aliases\.csv\?url$/, replacement: `${resolve(process.env.ALIASES_CSV)}?url` }] : []),
      ...(process.env.ARTISTS_CSV ? [{ find: /^.*data\/artists\.csv\?url$/, replacement: `${resolve(process.env.ARTISTS_CSV)}?url` }] : []),
    ],
  },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/data/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The search and data logic must stay fully tested. The UI is covered by the Playwright tests.
      include: ['src/core/**/*.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
      reporter: ['text', 'html'],
    },
  },
});
