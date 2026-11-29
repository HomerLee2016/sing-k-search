// What app.ts needs from a tab. Each tab owns its list, its pager and the taps inside it.

import type { Pager } from '../pager';

export interface Tab {
  /** The tab's page area. `undefined` keeps what is on screen (a search answer is still on its way). */
  view(): string | undefined;
  /** The tab's own pager (sort switch and pages). */
  pager: Pager;
  /** A tap inside the page area that the shared row and pager handling did not take. True when used. */
  click?(target: Element): boolean;
  /** Typing in a box inside the page area. */
  input?(target: Element): void;
}
