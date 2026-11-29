// The parts of a search row: the funnel and the search box. The tabs' header rows are built from them in
// filter-set.ts; the artist modal draws the same two parts, so they line up the same way.

import { escape, SEARCH_INPUT } from '../html';
import { icon } from '../icons';

/** The funnel icon at the start of a search row: only a picture, like the sort icon below it. It does nothing when tapped.
 * `attr` names it so tests can find it. */
export function filterIcon(attr: string): string {
  return `<span class="filter-icon" ${attr} aria-hidden="true">${icon('filter')}</span>`;
}

export interface SearchBoxOptions {
  /** Attribute on the form, such as `data-search-form`. */
  attr: string;
  id: string;
  /** Read by screen readers (the label is hidden). */
  label: string;
  placeholder: string;
  /** Text already typed, kept when the box is drawn again. */
  value?: string;
  /** Markup inside the box after the input (a spinner, a clear button). */
  inside?: string;
}

export function searchBox({ attr, id, label, placeholder, value, inside = '' }: SearchBoxOptions): string {
  const kept = value === undefined ? '' : ` value="${escape(value)}"`;
  return `<form class="search" role="search" ${attr}>
          ${icon('search')}
          <label class="visually-hidden" for="${id}">${label}</label>
          <input id="${id}" type="search"${kept} placeholder="${placeholder}" ${SEARCH_INPUT} />${inside}
        </form>`;
}
