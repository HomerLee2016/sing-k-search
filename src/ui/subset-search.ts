// The search box of a short list (Saved, Recent): it asks the same search engine as the Search tab (title and artist,
// initials, sound-alike and romanised spellings, readings, aliases, typo fallback) and keeps the songs of the list
// that the engine found, in the list's own order. Like Search, the last answer stays on screen until the next arrives.

import type { Song } from '../core/songs';
import type { App } from './context';
import type { SearchClient } from './search-client';

export interface SubsetSearch {
  /** The text in the box changed: ask the engine, then redraw. An empty text redraws at once. */
  ask(text: string): void;
  /** The songs of `songs` that the last answer holds (all of them when there is no text or no answer yet). */
  narrow(songs: Song[]): Song[];
}

export function createSubsetSearch(app: App, searcher: SearchClient): SubsetSearch {
  let found: Set<Song> | undefined;
  let asked = 0;
  return {
    ask(text) {
      const mine = (asked += 1);
      if (text.trim() === '') {
        found = undefined;
        app.render();
        return;
      }
      void searcher.search(text, Infinity).then((answer) => {
        if (mine !== asked) return; // a newer question was asked meanwhile
        found = new Set(answer.positions.map((at) => app.songs[at]));
        app.render();
      });
    },
    narrow: (songs) => (found ? songs.filter((song) => found!.has(song)) : songs),
  };
}
