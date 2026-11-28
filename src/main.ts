import songsCsv from '../data/songs.csv?raw';
import { parseSongs } from './core/songs';
import './styles.css';
import { startApp } from './ui/app';

startApp(document.getElementById('app') as HTMLElement, parseSongs(songsCsv));

// Works offline after the first visit (karaoke basements often have no signal).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
