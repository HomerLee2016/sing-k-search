// The search row: a column on the left (the funnel, or an empty lead), the search box, and things at its end
// (the country flag). Search, Artists and the artist modal all draw it, so they line up the same way.

import { escape, SEARCH_INPUT } from '../html';
import { icon } from '../icons';

/** The funnel: only songs with a number on the chosen machine. `attr` names it for its owner's click handler. */
export function filterButton(attr: string, pressed: boolean): string {
  return `<button type="button" class="icon-button filter" ${attr} aria-pressed="${pressed}" aria-label="Only songs with a number">${icon('filter')}</button>`;
}

/** The empty left column, where Search has its funnel, so the box starts at the same edge. */
export const LEAD = '<span class="lead" aria-hidden="true"></span>';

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
