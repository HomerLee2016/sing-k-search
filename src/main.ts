import aliasesUrl from '../data/aliases.csv?url';
import artistsUrl from '../data/artists.csv?url';
import songsUrl from '../data/songs.csv?url';
import { loadAliases, type Aliases } from './core/aliases';
import { loadArtists } from './core/artists';
import { loadSongs } from './core/songs';
import './styles/index.css';
import { startApp } from './ui/app';
import { showLoadError } from './ui/boot';
import { createSearchClient } from './ui/search-client';

const root = document.getElementById('app') as HTMLElement;

// The first visit loads the song list before the service worker is in charge, so save a copy for offline use here
// (same cache name as public/sw.js).
function keepOffline(url: string, response: Response): void {
  if (import.meta.env.PROD && 'caches' in window) {
    void caches.open('sing-k-v1').then((cache) => cache.put(url, response)).catch(() => undefined);
  }
}

// The song list and the artist list are their own files, so the app code stays small and both are fetched while the page starts.
// Songs point at artists by id, so the page cannot start without the artist list (a failed fetch shows the retry screen).
async function loadText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  keepOffline(url, response.clone());
  return response.text();
}

// The artist aliases (B2ST = BEAST = 비스트) are loaded the same way. Without them search still works, just without aliases.
async function loadAliasText(): Promise<string> {
  try {
    const response = await fetch(aliasesUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    keepOffline(aliasesUrl, response.clone());
    return await response.text();
  } catch {
    return '';
  }
}

async function start(): Promise<void> {
  try {
    const aliasText = loadAliasText();
    const [text, artistText] = await Promise.all([loadText(songsUrl), loadText(artistsUrl)]);
    const list = loadSongs(text, loadArtists(artistText));
    const aliasFile = await aliasText;
    const aliases: Aliases = loadAliases(aliasFile);
    startApp(root, list, createSearchClient(text, artistText, list.songs, aliasFile, aliases), aliases);
  } catch {
    showLoadError(root, () => void start());
  }
}
void start();

// Works offline after the first visit (karaoke basements often have no signal).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
