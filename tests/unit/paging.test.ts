import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SIZE, fitPageSize, pageContaining, paginate, sortItems, START, syncPaging, turn, type SortOption } from '../../src/core/paging';

const items = Array.from({ length: 25 }, (_, i) => i + 1);

describe('paginate', () => {
  it('slices the first page', () => {
    const page = paginate(items, 1, 10);
    expect(page.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(page).toMatchObject({ page: 1, pages: 3, size: 10, total: 25, offset: 0, hasPrev: false, hasNext: true });
  });

  it('keeps a short last page', () => {
    const page = paginate(items, 3, 10);
    expect(page.items).toEqual([21, 22, 23, 24, 25]);
    expect(page).toMatchObject({ page: 3, offset: 20, hasPrev: true, hasNext: false });
  });

  it('clamps pages out of range, fractions and NaN', () => {
    expect(paginate(items, 99, 10).page).toBe(3);
    expect(paginate(items, 0, 10).page).toBe(1);
    expect(paginate(items, -4, 10).page).toBe(1);
    expect(paginate(items, 2.9, 10).page).toBe(2);
    expect(paginate(items, Number.NaN, 10).page).toBe(1);
    expect(paginate(items, Infinity, 10).page).toBe(1);
  });

  it('uses the default size, and for sizes that make no sense', () => {
    expect(paginate(items, 1).size).toBe(DEFAULT_PAGE_SIZE);
    for (const size of [0, -3, 2.5, Number.NaN]) expect(paginate(items, 1, size).size).toBe(DEFAULT_PAGE_SIZE);
  });

  it('fits an exact multiple on its pages', () => {
    expect(paginate(items.slice(0, 20), 2, 10)).toMatchObject({ pages: 2, hasNext: false });
  });

  it('gives one empty page for an empty list', () => {
    expect(paginate([], 5, 10)).toEqual({ items: [], page: 1, pages: 1, size: 10, total: 0, offset: 0, hasPrev: false, hasNext: false });
  });

  it('pages a list that is only loaded as far as the reader has gone', () => {
    const loaded = items.slice(0, 20);
    const page = paginate(loaded, 2, 10, 25);
    expect(page.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(page).toMatchObject({ pages: 3, total: 25, hasNext: true });
  });

  it('works for any item type and does not change the list', () => {
    const words = ['a', 'b', 'c'];
    expect(paginate(words, 2, 2).items).toEqual(['c']);
    expect(words).toEqual(['a', 'b', 'c']);
  });
});

describe('syncPaging', () => {
  it('keeps the page for the same list', () => {
    const state = { key: 'search:봄', page: 4 };
    expect(syncPaging(state, 'search:봄')).toBe(state);
  });

  it('starts over for a different list', () => {
    expect(syncPaging({ key: 'search:봄', page: 4 }, 'search:가')).toEqual({ key: 'search:가', page: 1 });
    expect(syncPaging(START, 'top')).toEqual({ key: 'top', page: 1 });
  });
});

describe('turn', () => {
  it('moves by steps and leaves the key alone', () => {
    expect(turn({ key: 'top', page: 2 }, 1)).toEqual({ key: 'top', page: 3 });
    expect(turn({ key: 'top', page: 2 }, -1)).toEqual({ key: 'top', page: 1 });
  });
});

describe('sortItems', () => {
  const options: SortOption<number>[] = [
    { id: 'given', label: 'Given' },
    { id: 'down', label: 'Down', compare: (a, b) => b - a },
  ];
  const list = [2, 3, 1];

  it('keeps the given order when the option has no compare', () => {
    expect(sortItems(list, options, 'given')).toEqual({ items: list, id: 'given' });
  });

  it('sorts a copy with the chosen option', () => {
    expect(sortItems(list, options, 'down')).toEqual({ items: [3, 2, 1], id: 'down' });
    expect(list).toEqual([2, 3, 1]);
  });

  it('falls back to the first option for an unknown id', () => {
    expect(sortItems(list, options, 'nope').id).toBe('given');
  });

  it('copes with no options at all', () => {
    expect(sortItems(list, [], 'x')).toEqual({ items: list, id: 'x' });
  });
});

describe('fitPageSize', () => {
  it('counts the rows that fit', () => {
    expect(fitPageSize(530, 53)).toBe(10);
    expect(fitPageSize(579, 53)).toBe(10);
  });

  it('stays between the smallest and largest page', () => {
    expect(fitPageSize(50, 53)).toBe(5);
    expect(fitPageSize(5000, 53)).toBe(20);
    expect(fitPageSize(5000, 53, 3, 8)).toBe(8);
  });

  it('uses the default size when the measurements make no sense', () => {
    expect(fitPageSize(Number.NaN, 53)).toBe(DEFAULT_PAGE_SIZE);
    expect(fitPageSize(500, 0)).toBe(DEFAULT_PAGE_SIZE);
  });
});

describe('pageContaining', () => {
  it('finds the page that holds an item', () => {
    expect(pageContaining(0, 10)).toBe(1);
    expect(pageContaining(9, 10)).toBe(1);
    expect(pageContaining(10, 10)).toBe(2);
    expect(pageContaining(20, 5)).toBe(5);
  });

  it('copes with a negative offset or a zero size', () => {
    expect(pageContaining(-4, 10)).toBe(1);
    expect(pageContaining(7, 0)).toBe(8);
  });
});
