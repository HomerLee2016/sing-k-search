// The frame around every tab: the header (brand, TJ / KY switch, settings, the Search row), the page area,
// the bottom nav with the Saved count, the empty <dialog>s the sheets fill, the country list and the toast.

import { MACHINE_LABEL, MACHINE_NAME, MACHINES, type Machine } from '../core/songs';
import { countryMenu } from './components/country';
import type { App } from './context';
import { icon } from './icons';

/** `filterSets` is each tab's header row: funnel, search box and country button (src/ui/components/filter-set.ts). */
export function shellHtml(app: App, filterSets: string): string {
  return `
    <div class="shell">
      <header class="top">
        <div class="bar">
          <a class="brand" href="#/" aria-label="Sing-K home"><img class="brand-mark" src="./icon.svg" alt="" width="32" height="32" />Sing-K</a>
          <div class="segments" role="group" aria-label="Karaoke machine" data-machine-switch>
            ${MACHINES.map((machine) => `<button type="button" data-machine="${machine}" aria-label="${MACHINE_NAME[machine]}">${MACHINE_LABEL[machine]}</button>`).join('')}
          </div>
          <button type="button" class="icon-button" data-open-settings aria-label="Settings">${icon('gear')}</button>
        </div>
        ${filterSets}
      </header>
      <main class="content" id="content" tabindex="-1"></main>
    </div>
    <nav class="nav" aria-label="Main">
      <div class="nav-inner">
        <a href="#/" data-nav="search">${icon('search')}<span class="nav-label">Search</span></a>
        <a href="#/artists" data-nav="artists">${icon('users')}<span class="nav-label">Artists</span></a>
        <a href="#/top" data-nav="top">${icon('history')}<span class="nav-label">Recent</span></a>
        <a href="#/saved" data-nav="saved">${icon('star')}<span class="nav-label">Saved <span class="count" data-saved-count></span></span></a>
      </div>
    </nav>
    <dialog class="sheet" id="song-sheet" aria-labelledby="song-sheet-title"></dialog>
    <dialog class="sheet artist-sheet" id="artist-sheet" aria-labelledby="artist-sheet-title"></dialog>
    <dialog class="sheet" id="settings-sheet" aria-labelledby="settings-title"></dialog>
    <dialog class="sheet" id="transfer-sheet" aria-labelledby="transfer-title"></dialog>
    ${countryMenu(app.prefs.country)}
    <div class="toast" role="status" aria-live="polite" popover="manual" hidden></div>`;
}

/** The header and nav parts that follow the state: current tab, chosen machine, Saved count. */
export function syncShell(app: App): void {
  const { root, prefs, byId } = app;
  const current = app.route();
  root.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => {
    if (link.dataset.nav === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  root.querySelectorAll<HTMLButtonElement>('[data-machine]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.machine === prefs.machine));
  });
  const count = root.querySelector<HTMLElement>('[data-saved-count]')!;
  count.textContent = String(prefs.saved.filter((id) => byId.has(id)).length);
  count.hidden = count.textContent === '0';
}

/** The TJ / KY switch in the header. `changed` runs after a new machine is saved. */
export function mountMachineSwitch(app: App, changed: () => void): void {
  app.root.querySelector<HTMLElement>('[data-machine-switch]')!.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-machine]');
    if (!button || button.dataset.machine === app.prefs.machine) return;
    app.prefs.machine = button.dataset.machine as Machine;
    app.persist();
    changed();
  });
}
