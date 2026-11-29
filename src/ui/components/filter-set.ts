// The "filter set": the funnel, the search box and the country button, in the sticky header. Every tab has one,
// all drawn here, so the three controls are always together and in the same place. A new tab adds one entry
// to its own file (a FilterSet) and calls mountQueryBox; it never draws these controls by hand.

import { MACHINE_LABEL } from '../../core/songs';
import type { App, Route } from '../context';
import { icon } from '../icons';
import { countryButton } from './country';
import { filterButton, searchBox } from './search-row';

export interface FilterSet {
  /** The tab this row belongs to; the row shows only on that tab. */
  route: Route;
  /** Names the row and form for tests and styles: `data-<name>-row`, `data-<name>-form`. */
  name: string;
  id: string;
  /** Read by screen readers (the label is hidden). */
  label: string;
  placeholder: string;
  /** Markup inside the box before the clear button (the Search tab's spinner). */
  inside?: string;
}

/** One header row, hidden until its tab is open. */
export function filterSetHtml(app: App, set: FilterSet): string {
  return `<div class="search-row" data-set="${set.route}" data-${set.name}-row hidden>
          ${filterButton('data-filter', app.state.onlyNumbered)}
          ${searchBox({
            attr: `data-${set.name}-form`,
            id: set.id,
            label: set.label,
            placeholder: set.placeholder,
            inside: `${set.inside ?? ''}
            <button type="button" class="icon-button clear" data-clear aria-label="Clear search" hidden>${icon('close')}</button>`,
          })}
          ${countryButton(app.prefs.country)}
        </div>`;
}

/** Shows the row of the open tab and marks the funnel. */
export function syncFilterSets(app: App): void {
  const current = app.route();
  app.root.querySelectorAll<HTMLElement>('[data-set]').forEach((row) => (row.hidden = row.dataset.set !== current));
  app.root.querySelectorAll<HTMLElement>('[data-filter]').forEach((button) => button.setAttribute('aria-pressed', String(app.state.onlyNumbered)));
}

/** One funnel setting for every tab. `changed` runs after a tap, so the tabs can start at page 1 and redraw. */
export function mountFunnel(app: App, changed: () => void): void {
  app.root.querySelectorAll<HTMLElement>('[data-filter]').forEach((button) =>
    button.addEventListener('click', () => {
      app.state.onlyNumbered = !app.state.onlyNumbered;
      app.toast(app.state.onlyNumbered ? `Only songs with a ${MACHINE_LABEL[app.prefs.machine]} number` : 'All songs');
      changed();
    }),
  );
}

export interface QueryBox {
  input: HTMLInputElement;
  /** Put text in the box (shows or hides the clear button). Does not call `changed`. */
  set(text: string): void;
}

/** Wires a tab's search box and clear button. `changed(text)` runs after each key and after a clear. */
export function mountQueryBox(app: App, set: FilterSet, changed: (text: string) => void): QueryBox {
  const form = app.root.querySelector<HTMLFormElement>(`[data-${set.name}-form]`)!;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const clear = form.querySelector<HTMLButtonElement>('[data-clear]')!;
  const show = (text: string) => {
    input.value = text;
    clear.hidden = text === '';
  };
  input.addEventListener('input', () => {
    clear.hidden = input.value === '';
    changed(input.value);
  });
  // The keyboard's Search key only hides the keyboard; results are already live.
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    input.blur();
  });
  clear.addEventListener('click', () => {
    show('');
    changed('');
    input.focus();
  });
  return { input, set: show };
}
