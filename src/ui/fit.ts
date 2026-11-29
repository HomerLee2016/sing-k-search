// Rows per page follow the window height: whatever fits between the header and the pager. The row, sort row and
// pager heights are measured from the screen (they grow with the text size); the constants are only the first guess.
// Measured when the app opens and when the window changes, but not while typing: the phone keyboard
// shrinks the window and must not change the page size under your fingers.

import { DEFAULT_PAGE_SIZE, fitPageSize } from '../core/paging';

const ROW_HEIGHT = 53; // a row (52px) and its border
const SORT_ROW = 54; // the sort switch and its margin
const PAGER_ROW = 62; // the pager and its padding
const LIST_GAP = 12;

const rowHeight = (inside: ParentNode) => {
  const row = inside.querySelector<HTMLElement>('.row');
  return row ? row.offsetHeight + 1 : ROW_HEIGHT;
};

export interface Fit {
  /** Rows per page for the main list. */
  rows(): number;
  /** Measure, redraw, and measure once more: the first redraw can change the row heights (a new text size). */
  refit(): void;
}

export function createFit(root: HTMLElement, content: HTMLElement, render: () => void): Fit {
  let fitRows = DEFAULT_PAGE_SIZE;

  function measure(): void {
    const header = root.querySelector<HTMLElement>('.top')!.offsetHeight;
    const nav = root.querySelector<HTMLElement>('.nav')!.offsetHeight;
    // Real heights when the screen shows them (rows, the sort row and the pager grow with the text size), else a first guess.
    const tools = content.querySelector<HTMLElement>('.sorts-row');
    const bar = content.querySelector<HTMLElement>('.pager');
    const toolsHeight = tools ? tools.offsetHeight + 10 : SORT_ROW;
    const barHeight = bar ? bar.offsetHeight : PAGER_ROW;
    fitRows = fitPageSize(window.innerHeight - header - nav - toolsHeight - barHeight - LIST_GAP, rowHeight(content));
  }

  function refit(): void {
    measure();
    render();
    const was = fitRows;
    measure();
    if (fitRows !== was) render();
  }

  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    const typing = document.activeElement instanceof HTMLInputElement;
    if (typing && window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    refit();
  });

  return { rows: () => fitRows, refit };
}

/** Rows per page inside a sheet with a list (the artist modal): what fits under its head, filter row and sort row, above the pager. */
export function sheetRows(sheet: HTMLElement): number {
  const head = sheet.querySelector<HTMLElement>('.sheet-head');
  const above = (head?.offsetHeight ?? 52) + 60 + 54 + 60; // head, filter row, sort row, pager and padding
  return fitPageSize(sheet.clientHeight - above, rowHeight(sheet));
}
