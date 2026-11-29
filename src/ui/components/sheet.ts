// What every sheet shares: the head with its Close button, and closing by the X, Escape (built into
// <dialog>) or a tap on the dimmed backdrop.

import { icon } from '../icons';

/** The sheet head: Close on the left, then `rest` (a title, and an empty span to keep the title centred). */
export function sheetHead(rest: string): string {
  return `<div class="sheet-head">
        <button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>
        ${rest}
      </div>`;
}

export function closeOnBackdrop(sheet: HTMLDialogElement): void {
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target === sheet || target.closest('[data-close]')) sheet.close();
  });
}
