// Applies the Light / Dark / Device choice. public/theme.js does the same before first paint.
import type { TextSize, Theme } from '../core/prefs';

const BAR = { light: '#f7f5fb', dark: '#0d0b14' };
const query = () => window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(theme: Theme): void {
  const dark = theme === 'dark' || (theme === 'device' && query().matches);
  const mode = dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = mode;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[mode]);
}

/** Small, Medium or Large text: the CSS scales every type size from this. public/theme.js does the same before first paint. */
export function applyTextSize(size: TextSize): void {
  document.documentElement.dataset.text = size;
}

/** Re-applies when the phone switches between light and dark, while "Device" is chosen. */
export function followDevice(current: () => Theme): void {
  query().addEventListener('change', () => {
    if (current() === 'device') applyTheme('device');
  });
}
