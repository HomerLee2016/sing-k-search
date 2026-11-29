import aliasesUrl from '../data/aliases.csv?url';
import artistsUrl from '../data/artists.csv?url';
import songsUrl from '../data/songs.csv?url';
import { loadAliases, type Aliases } from './core/aliases';
import { assignCountries, parseArtists } from './core/countries';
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

// The song list is its own file, so the app code stays small and the list is fetched while the page starts.
// The artist countries are loaded beside the song list. If they cannot be read the app still works, without countries.
async function loadCountries(): Promise<Map<string, string>> {
  try {
    const response = await fetch(artistsUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    keepOffline(artistsUrl, response.clone());
    return parseArtists(await response.text()).countries;
  } catch {
    return new Map();
  }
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
    const countries = loadCountries();
    const aliasText = loadAliasText();
    const response = await fetch(songsUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    keepOffline(songsUrl, response.clone());
    const text = await response.text();
    const list = loadSongs(text);
    assignCountries(list.songs, await countries);
    const aliasFile = await aliasText;
    const aliases: Aliases = loadAliases(aliasFile);
    startApp(root, list, createSearchClient(text, list.songs, aliasFile, aliases), aliases);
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
