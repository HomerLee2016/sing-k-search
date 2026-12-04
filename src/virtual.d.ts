// Made at build time by scripts/readings-plugin.ts.
declare module 'virtual:song-readings' {
  import type { Readings } from './core/han';
  const readings: Readings;
  export default readings;
}

// The day the song data files last changed, set at build time by vite.config.ts (scripts/data-date.ts).
declare const __DATA_UPDATED__: string;
