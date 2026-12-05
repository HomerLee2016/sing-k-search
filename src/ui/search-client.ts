// Asks the search worker for results, and searches on the page itself if workers are not available.

import type { Aliases } from '../core/aliases';
import type { Song } from '../core/songs';

export interface SearchAnswer {
  /** Places in the song list of the best songs, best first. */
  positions: number[];
  /** How many songs match in all. */
  total: number;
}

export type SearchTarget = 'songs' | 'artists';

export interface SearchClient {
  /** `target` 'artists' searches one entry per artist (see artistEntries) instead of the songs. */
  search(query: string, limit: number, target?: SearchTarget): Promise<SearchAnswer>;
}

/** Searches on the page itself, one task later so the page can draw first. */
export function pageSearch(songs: Song[], aliases?: Aliases): SearchClient {
  // The search code and the Chinese readings load only when the page has to search by itself (no worker).
  const make = (target: SearchTarget) =>
    Promise.all([import('../core/search'), import('../core/browse'), import('virtual:song-readings')]).then(([search, browse, readings]) =>
      search.createSearcher(target === 'artists' ? browse.artistEntries(browse.artistGroups(songs)) : songs, readings.default, aliases),
    );
  const searchers: Partial<Record<SearchTarget, ReturnType<typeof make>>> = {};
  return {
    search: (query, limit, target = 'songs') =>
      new Promise((resolve) => {
        setTimeout(() => {
          void (searchers[target] ??= make(target)).then((ready) => {
            const { positions, total } = ready.search(query, limit);
            resolve({ positions, total });
          });
        }, 0);
      }),
  };
}

export function createSearchClient(text: string, artistText: string, songs: Song[], aliasText: string, aliases: Aliases): SearchClient {
  if (typeof Worker === 'undefined') return pageSearch(songs, aliases);
  let worker: Worker;
  try {
    worker = new Worker(new URL('../worker/search.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return pageSearch(songs, aliases);
  }
  let fallback: SearchClient | undefined;
  let nextId = 0;
  const waiting = new Map<number, { query: string; limit: number; target?: SearchTarget; resolve: (answer: SearchAnswer) => void }>();

  worker.onmessage = (event: MessageEvent<SearchAnswer & { id: number }>) => {
    const request = waiting.get(event.data.id);
    waiting.delete(event.data.id);
    request?.resolve({ positions: event.data.positions, total: event.data.total });
  };
  // If the worker cannot start (blocked, or an old browser), search on the page instead, including what was already asked.
  worker.onerror = () => {
    fallback = pageSearch(songs, aliases);
    for (const request of waiting.values()) void fallback.search(request.query, request.limit, request.target).then(request.resolve);
    waiting.clear();
  };
  worker.postMessage({ type: 'init', text, artists: artistText, aliases: aliasText });

  return {
    search: (query, limit, target) => {
      if (fallback) return fallback.search(query, limit, target);
      return new Promise((resolve) => {
        const id = (nextId += 1);
        waiting.set(id, { query, limit, target, resolve });
        worker.postMessage({ type: 'search', id, query, limit, target });
      });
    },
  };
}
