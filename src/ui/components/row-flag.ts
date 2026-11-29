// The small flag in front of an artist name, the same on every list (songs, Artists, the artist modal).
// Every known country has one, Korea included. An artist with no country gets an empty slot of the same
// size, so names still line up.

import { choiceOf, COUNTRY_NAME } from '../../core/countries';
import { flag } from '../flags';

export function rowFlag(country: string): string {
  const choice = choiceOf(country);
  if (!choice) return '<span class="row-flag blank" aria-hidden="true"></span>';
  return `<span class="row-flag" role="img" aria-label="${COUNTRY_NAME[choice]}">${flag(country)}</span>`;
}
