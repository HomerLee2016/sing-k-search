// Paging for any list: pure functions, no DOM and no knowledge of songs.
// The UI asks for a page of `items`; the reply says which page it really is,
// so a request past the end (a shorter list, an unsaved song) lands on the last page.

/** Rows per page. Ten rows plus the pager fit one phone screen with no scrolling. */
export const DEFAULT_PAGE_SIZE = 10;

export interface Page<T> {
  /** The items on this page. */
  items: T[];
  /** This page, counted from 1. Always within 1..pages. */
  page: number;
  pages: number;
  size: number;
  /** Items in the whole list. */
  total: number;
  /** Index of this page's first item in the whole list (0 when the list is empty). Add the row's position to rank rows. */
  offset: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** Page `page` (from 1) of `items`. Out-of-range pages are clamped; a size below 1 uses the default.
 * `total` is for a list that is only loaded as far as the reader has gone (the first items are in `items`, the rest are not yet). */
export function paginate<T>(items: readonly T[], page: number, size: number = DEFAULT_PAGE_SIZE, total: number = items.length): Page<T> {
  const perPage = Number.isInteger(size) && size >= 1 ? size : DEFAULT_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(pages, Math.max(1, Number.isFinite(page) ? Math.trunc(page) : 1));
  const offset = (current - 1) * perPage;
  return {
    items: items.slice(offset, offset + perPage),
    page: current,
    pages,
    size: perPage,
    total,
    offset,
    hasPrev: current > 1,
    hasNext: current < pages,
  };
}

/** Where the reader is: which list (`key`) and which page of it. */
export interface PagingState {
  key: string;
  page: number;
}

export const START: PagingState = { key: '', page: 1 };

/** Same list keeps its page (a star tap re-renders in place); a different list starts at page 1. */
export function syncPaging(state: PagingState, key: string): PagingState {
  return state.key === key ? state : { key, page: 1 };
}

/** Move by `step` pages. The result may be out of range; `paginate` clamps it. */
export function turn(state: PagingState, step: number): PagingState {
  return { key: state.key, page: state.page + step };
}

/** One way to order a list. No `compare` means "keep the order the list came in" (best match, saved order, ...). */
export interface SortOption<T> {
  id: string;
  /** Short, shown on the sort control. */
  label: string;
  compare?: (a: T, b: T) => number;
}

/** `items` ordered by the option called `id`; an unknown id uses the first option. Never changes `items`. */
export function sortItems<T>(items: readonly T[], options: readonly SortOption<T>[], id: string): { items: readonly T[]; id: string } {
  const option = options.find((candidate) => candidate.id === id) ?? options[0];
  if (!option?.compare) return { items, id: option?.id ?? id };
  return { items: [...items].sort(option.compare), id: option.id };
}

/** How many rows of `rowHeight` fit in `available` pixels, kept between `min` and `max`. */
export function fitPageSize(available: number, rowHeight: number, min = 5, max = 20): number {
  const fits = Number.isFinite(available) && rowHeight > 0 ? Math.floor(available / rowHeight) : DEFAULT_PAGE_SIZE;
  return Math.min(max, Math.max(min, fits));
}

/** The page (from 1) that holds the item at `offset` when pages have `size` items. Keeps the reader's place when the size changes. */
export function pageContaining(offset: number, size: number): number {
  return Math.floor(Math.max(0, offset) / Math.max(1, size)) + 1;
}
