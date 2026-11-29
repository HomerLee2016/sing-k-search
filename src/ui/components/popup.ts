// Keyboard moves shared by the popup lists (the country list and the Saved menu).

/** Moves focus for ArrowDown / ArrowUp (wrapping), and Home / End when `ends` is true. True when the key was used. */
export function moveFocus(items: HTMLElement[], key: string, ends = false): boolean {
  const at = items.indexOf(document.activeElement as HTMLElement);
  let next: number;
  if (key === 'ArrowDown') next = (at + 1) % items.length;
  else if (key === 'ArrowUp') next = (at - 1 + items.length) % items.length;
  else if (ends && key === 'Home') next = 0;
  else if (ends && key === 'End') next = items.length - 1;
  else return false;
  items[next]?.focus();
  return true;
}
