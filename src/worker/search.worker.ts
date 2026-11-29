// Searches the song list away from the page, so typing never waits for a search.
// The page sends the song file once ("init") and then one question at a time ("search"); answers are song places and a count.

import readings from 'virtual:song-readings';
import { loadAliases } from '../core/aliases';
import { createSearcher, type Searcher } from '../core/search';
import { loadSongs } from '../core/songs';

const scope = self as unknown as Worker;
let searcher: Searcher | undefined;

// Search keys are made in small steps, so a question that arrives meanwhile waits at most a few milliseconds.
function warm(): void {
  if (searcher && !searcher.warm(12)) setTimeout(warm, 4);
}

scope.onmessage = (event: MessageEvent<{ type: 'init'; text: string; aliases: string } | { type: 'search'; id: number; query: string; limit: number }>) => {
  const message = event.data;
  if (message.type === 'init') {
    searcher = createSearcher(loadSongs(message.text).songs, readings, loadAliases(message.aliases));
    setTimeout(warm, 0);
  } else if (searcher) {
    const { positions, total } = searcher.search(message.query, message.limit);
    scope.postMessage({ id: message.id, positions, total });
  }
};
