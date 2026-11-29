import songsUrl from '../data/songs.csv?url';
import { loadSongs } from './core/songs';
import './styles.css';
import { startApp } from './ui/app';
import { showLoadError } from './ui/boot';
import { createSearchClient } from './ui/search-client';

const root = document.getElementById('app') as HTMLElement;

// The first visit loads the song list before the service worker is in charge, so save a copy for offline use here
// (same cache name as public/sw.js).
function keepOffline(response: Response): void {
  if (import.meta.env.PROD && 'caches' in window) {
    void caches.open('sing-k-v1').then((cache) => cache.put(songsUrl, response)).catch(() => undefined);
  }
}

// The song list is its own file, so the app code stays small and the list is fetched while the page starts.
async function start(): Promise<void> {
  try {
    const response = await fetch(songsUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    keepOffline(response.clone());
    const text = await response.text();
    const list = loadSongs(text);
    startApp(root, list, createSearchClient(text, list.songs));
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
