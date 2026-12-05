// Searches the song list away from the page, so typing never waits for a search.
// The page sends the song file once ("init") and then one question at a time ("search"); answers are song places and a count.

import readings from 'virtual:song-readings';
import { loadAliases, type Aliases } from '../core/aliases';
import { loadArtists } from '../core/artists';
import { artistEntries, artistGroups } from '../core/browse';
import { createSearcher, type Searcher } from '../core/search';
import { loadSongs, type Song } from '../core/songs';

const scope = self as unknown as Worker;
let searcher: Searcher | undefined;
let artistSearcher: Searcher | undefined;
let songs: Song[] = [];
let aliases: Aliases | undefined;

// Search keys are made in small steps, so a question that arrives meanwhile waits at most a few milliseconds.
function warm(): void {
  if (searcher && !searcher.warm(12)) setTimeout(warm, 4);
}

scope.onmessage = (event: MessageEvent<{ type: 'init'; text: string; artists: string; aliases: string } | { type: 'search'; id: number; query: string; limit: number; target?: 'songs' | 'artists' }>) => {
  const message = event.data;
  if (message.type === 'init') {
    songs = loadSongs(message.text, loadArtists(message.artists)).songs;
    aliases = loadAliases(message.aliases);
    searcher = createSearcher(songs, readings, aliases);
    setTimeout(warm, 0);
  } else if (searcher) {
    // The artist searcher (one entry per artist, same engine) is made the first time Artists asks.
    if (message.target === 'artists') artistSearcher ??= createSearcher(artistEntries(artistGroups(songs)), readings, aliases);
    const { positions, total } = (message.target === 'artists' ? artistSearcher! : searcher).search(message.query, message.limit);
    scope.postMessage({ id: message.id, positions, total });
  }
};
