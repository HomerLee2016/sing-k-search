// The "nothing here" message every list uses: an optional icon, a short heading, an optional hint.

import { icon, type IconName } from '../icons';

export interface EmptyOptions {
  /** A data attribute tests and styles can find it by, such as `data-no-results`. */
  attr?: string;
  icon?: IconName;
  title: string;
  text?: string;
}

export function empty({ attr, icon: name, title, text }: EmptyOptions): string {
  return `<div class="empty"${attr ? ` ${attr}` : ''}>${name ? icon(name) : ''}<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>`;
}
