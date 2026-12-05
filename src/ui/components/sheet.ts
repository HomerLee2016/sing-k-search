// What every sheet shares: the head with its Close button, and closing by the X, Escape or a tap on the
// dimmed backdrop. Closing slides the sheet down first (CSS `.closing`); with reduced motion it just closes.

import { icon } from '../icons';

/** The sheet head: an empty left slot (or a Back button, hidden until a sub-page opens), the title in the middle,
 * and Close at the top-right on every sheet. `title` is an `<h2>` or nothing. */
export function sheetHead(title: string, options: { back?: boolean } = {}): string {
  const left = options.back
    ? `<button type="button" class="text-button head-back" data-back hidden>${icon('prev')}<span>Back</span></button>`
    : '<span></span>';
  return `<div class="sheet-head${options.back ? ' has-back' : ''}">
        ${left}
        ${title || '<span></span>'}
        <button type="button" class="icon-button head-close" data-close aria-label="Close">${icon('close')}</button>
      </div>`;
}

/** Longest wait for the slide-down; if `animationend` never comes (a hidden tab) the sheet closes anyway. */
const CLOSE_LIMIT_MS = 400;

/** Closes the sheet after its slide-down has finished. Without motion (reduced motion, or nothing to animate) it closes at once. */
export function closeSheet(sheet: HTMLDialogElement): void {
  if (!sheet.open || sheet.classList.contains('closing')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return sheet.close();
  sheet.classList.add('closing');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    sheet.removeEventListener('animationend', onEnd);
    sheet.classList.remove('closing');
    sheet.close();
  };
  const onEnd = (event: AnimationEvent) => {
    if (event.target === sheet) finish();
  };
  sheet.addEventListener('animationend', onEnd);
  setTimeout(finish, CLOSE_LIMIT_MS);
}

export function closeOnBackdrop(sheet: HTMLDialogElement): void {
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target === sheet || target.closest('[data-close]')) closeSheet(sheet);
  });
  // Escape slides down too, instead of vanishing.
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeSheet(sheet);
  });
  // A close from elsewhere (a new tab) must not leave the sheet marked as closing.
  sheet.addEventListener('close', () => sheet.classList.remove('closing'));
}
