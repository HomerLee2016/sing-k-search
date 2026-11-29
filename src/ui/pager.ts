// The reusable pager: one list at a time, with an optional sort switch and "‹ 2 / 12 ›" under the list.
// It knows nothing about songs. A screen gives it a key (which list this is), the items and the ways
// to sort them; it hands back one page, plus the sort control and the pager bar to draw around it.
//
//   const pager = createPager();                              // one per screen: each keeps its own page and sort
//   const page = pager.show('search:봄', results, SORTS);     // same key keeps the page; a new key or sort starts at 1
//   html = pager.tools() + rows(page.items) + pager.bar(page);
//   on click: if (pager.handle(target)) { render(); pager.focus(container); }

import { DEFAULT_PAGE_SIZE, pageContaining, paginate, sortItems, START, syncPaging, turn, type Page, type PagingState, type SortOption } from '../core/paging';
import { icon } from './icons';

export interface Pager {
  /** The page of `items` to show for the list called `key`, in the chosen order. */
  show<T>(key: string, items: readonly T[], sorts?: readonly SortOption<T>[], total?: number): Page<T>;
  /** The chosen sort ('' until the screen first shows a list: that is the list's own order). */
  sort(): string;
  /** How many items must be loaded to show the current page. */
  want(): number;
  /** Back to page 1 of the same list (the query changed). */
  reset(): void;
  /** The sort switch for the list last shown. Empty when there is nothing to choose between.
   * `after` is markup for the end of the same row (a tab's menu button). */
  tools(after?: string): string;
  /** The pager bar for `page`. Empty when everything fits on one page. */
  bar(page: Page<unknown>): string;
  /** Turns the page or changes the sort if `target` is inside one of the pager's buttons. True means "re-render". */
  handle(target: Element): boolean;
  /** After a re-render, puts focus back on the button that was used (or the other one at the end of the list). */
  focus(container: ParentNode): void;
}

/** `size` is a number, or a function asked on every `show` (so it can follow the screen). */
export function createPager(size: number | (() => number) = DEFAULT_PAGE_SIZE): Pager {
  let state: PagingState = START;
  let sortId = '';
  let choices: readonly { id: string; label: string }[] = [];
  let lastStep = 0;
  let lastSort = '';
  let lastSize = 0;
  let lastOffset = 0;
  // The last sorted list, so a redraw (a star tap, a page turn) does not sort tens of thousands of songs again.
  let sortedFrom: { key: string; id: string; items: readonly unknown[]; result: readonly unknown[] } | undefined;
  const perPageNow = () => (typeof size === 'function' ? size() : size);
  return {
    show<T>(key: string, items: readonly T[], sorts: readonly SortOption<T>[] = [], total?: number) {
      const pick = sorts.length ? sorts.find((option) => option.id === sortId) ?? sorts[0] : undefined;
      let sorted: readonly T[];
      if (sortedFrom && sortedFrom.key === key && sortedFrom.id === pick?.id && sortedFrom.items === items) sorted = sortedFrom.result as readonly T[];
      else {
        sorted = sortItems(items, sorts, sortId).items;
        sortedFrom = { key, id: pick?.id ?? '', items, result: sorted };
      }
      sortId = pick?.id ?? sortId;
      choices = sorts.map(({ id, label }) => ({ id, label }));
      state = syncPaging(state, `${key}|${sortId}`);
      const perPage = perPageNow();
      // A different page size keeps the first row you were looking at on screen.
      const wanted = lastSize !== 0 && perPage !== lastSize ? pageContaining(lastOffset, perPage) : state.page;
      const page = paginate(sorted, wanted, perPage, total);
      state = { key: state.key, page: page.page };
      lastSize = page.size;
      lastOffset = page.offset;
      return page;
    },

    sort: () => sortId,
    want: () => state.page * perPageNow(),
    reset() {
      state = { key: state.key, page: 1 };
    },

    tools(after = '') {
      if (choices.length < 2) return '';
      const buttons = choices.map(({ id, label }) => `<button type="button" data-sort-id="${id}" aria-pressed="${id === sortId}">${label}</button>`);
      return `<div class="sorts-row"><span class="lead">${icon('sort')}</span><div class="segments sorts" role="group" aria-label="Sort by" data-sorts>${buttons.join('')}</div>${after}</div>`;
    },

    bar(page) {
      if (page.pages <= 1) return '';
      return `<nav class="pager" aria-label="Pages">
        <button type="button" class="pager-button" data-page-step="-1" aria-label="Previous page"${page.hasPrev ? '' : ' disabled'}>${icon('prev')}</button>
        <span class="pager-at" aria-label="Page ${page.page} of ${page.pages}" aria-current="page">${page.page} / ${page.pages}</span>
        <button type="button" class="pager-button" data-page-step="1" aria-label="Next page"${page.hasNext ? '' : ' disabled'}>${icon('next')}</button>
      </nav>`;
    },

    handle(target) {
      const sort = target.closest<HTMLButtonElement>('[data-sort-id]');
      if (sort) {
        lastStep = 0;
        lastSort = sort.dataset.sortId ?? '';
        sortId = lastSort;
        state = { key: state.key, page: 1 };
        return true;
      }
      const button = target.closest<HTMLButtonElement>('[data-page-step]');
      if (!button || button.disabled) return false;
      lastStep = Number(button.dataset.pageStep);
      lastSort = '';
      state = turn(state, lastStep);
      return true;
    },

    focus(container) {
      const wanted = lastSort
        ? container.querySelector<HTMLButtonElement>(`[data-sort-id="${lastSort}"]`)
        : container.querySelector<HTMLButtonElement>(`[data-page-step="${lastStep}"]:not(:disabled)`);
      (wanted ?? container.querySelector<HTMLButtonElement>('[data-page-step]:not(:disabled)'))?.focus();
    },
  };
}
