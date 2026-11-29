// Small flags drawn as inline SVG, so they look the same on every phone. Windows Chrome and some iPhones
// do not draw flag emoji. These are simple versions, readable at 22px; no network, no emoji font.

import { choiceOf } from '../core/countries';

const FLAGS: Record<string, string> = {
  KR: '<rect width="30" height="20" fill="#fff"/><path d="M15 5a5 5 0 0 1 0 10a2.5 2.5 0 0 1 0-5a2.5 2.5 0 0 0 0-5z" fill="#cd2e3a"/><path d="M15 15a5 5 0 0 1 0-10a2.5 2.5 0 0 0 0 5a2.5 2.5 0 0 1 0 5z" fill="#0047a0"/><path d="M4 4l3 2M5 3l3 2M26 16l-3-2M25 17l-3-2M26 4l-3 2M25 3l-3 2M4 16l3-2M5 17l3-2" stroke="#000" stroke-width="1"/>',
  JP: '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/>',
  CN: '<rect width="30" height="20" fill="#de2910"/><path d="M6 3l1.2 3.6h3.8l-3.1 2.2 1.2 3.6L6 10.2 2.9 12.4l1.2-3.6L1 6.6h3.8z" fill="#ffde00"/>',
  HK: '<rect width="30" height="20" fill="#de2910"/><g fill="#fff"><circle cx="15" cy="5.6" r="2.4"/><circle cx="19.1" cy="8.6" r="2.4"/><circle cx="17.5" cy="13.4" r="2.4"/><circle cx="12.5" cy="13.4" r="2.4"/><circle cx="10.9" cy="8.6" r="2.4"/></g>',
  TW: '<rect width="30" height="20" fill="#fe0000"/><rect width="15" height="10" fill="#000095"/><circle cx="7.5" cy="5" r="2.6" fill="#fff"/><circle cx="7.5" cy="5" r="1.8" fill="#000095"/><circle cx="7.5" cy="5" r="1.4" fill="#fff"/>',
  // Other countries: a neutral tag, not a flag.
  other: '<rect width="30" height="20" fill="#8a8f98"/><path d="M8 10h14M15 5v10" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  // No filter: a globe.
  all: '<rect width="30" height="20" fill="#2a7de1"/><circle cx="15" cy="10" r="7" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M8 10h14M15 3c-3 3-3 11 0 14M15 3c3 3 3 11 0 14" fill="none" stroke="#fff" stroke-width="1.2"/>',
};

/** A flag for a country code or a button choice. Codes without their own flag give the neutral "other" tag. */
export function flag(code: string): string {
  const key = code === 'all' ? 'all' : (choiceOf(code) || 'other');
  return `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true" focusable="false"><g>${FLAGS[key]}</g></svg>`;
}
