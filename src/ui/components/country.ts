// The country button (a flag only, at the end of a search row) and its list: one floating list under
// whichever flag button was tapped. Closes on a pick, a tap outside or Escape.

import { COUNTRY_CHOICES, COUNTRY_NAME, type CountryChoice } from '../../core/countries';
import type { App } from '../context';
import { flag } from '../flags';
import { moveFocus } from './popup';

/** The flag-only button. It opens the country list. */
export function countryButton(choice: CountryChoice): string {
  return `<button type="button" class="icon-button country" data-country aria-haspopup="listbox" aria-expanded="false" aria-label="Country: ${COUNTRY_NAME[choice]}">${flag(choice)}</button>`;
}

/** The list itself, drawn once at the end of the page. */
export function countryMenu(choice: CountryChoice): string {
  return `<ul class="country-menu" role="listbox" aria-label="Country" data-country-menu hidden>
      ${COUNTRY_CHOICES.map((option) => `<li role="option" tabindex="-1" data-country-choice="${option}" aria-selected="${choice === option}">${flag(option)}<span>${COUNTRY_NAME[option]}</span></li>`).join('')}
    </ul>`;
}

export interface CountryControl {
  /** Marks the chosen country in the list (after a redraw). */
  sync(): void;
}

/** Wires every flag button under `app.root` to the one list. `changed` runs after a new choice is saved. */
export function mountCountry(app: App, changed: () => void): CountryControl {
  const { root, prefs } = app;
  const menu = root.querySelector<HTMLElement>('[data-country-menu]')!;
  let owner: HTMLElement | undefined;

  function close(focusButton = false): void {
    menu.hidden = true;
    owner?.setAttribute('aria-expanded', 'false');
    if (focusButton) owner?.focus();
    owner = undefined;
  }

  function open(button: HTMLElement): void {
    owner = button;
    button.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    const at = button.getBoundingClientRect();
    menu.style.top = `${at.bottom + 6}px`;
    menu.style.right = `${Math.max(8, document.documentElement.clientWidth - at.right)}px`;
    menu.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }

  function pick(choice: CountryChoice): void {
    close(true);
    if (choice === prefs.country) return;
    prefs.country = choice;
    app.persist();
    root.querySelectorAll<HTMLElement>('[data-country]').forEach((button) => {
      button.innerHTML = flag(choice);
      button.setAttribute('aria-label', `Country: ${COUNTRY_NAME[choice]}`);
    });
    app.toast(COUNTRY_NAME[choice]);
    changed();
  }

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLElement>('[data-country]');
    const option = target.closest<HTMLElement>('[data-country-choice]');
    if (option) pick(option.dataset.countryChoice as CountryChoice);
    else if (button) {
      const wasOpen = !menu.hidden && owner === button;
      close();
      if (!wasOpen) open(button);
    } else if (!menu.hidden) close();
  });
  menu.addEventListener('keydown', (event) => {
    const options = [...menu.querySelectorAll<HTMLElement>('[data-country-choice]')];
    if (event.key === 'Enter' || event.key === ' ') pick((document.activeElement as HTMLElement).dataset.countryChoice as CountryChoice);
    else if (!moveFocus(options, event.key)) return;
    event.preventDefault();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) close(true);
  });

  return {
    sync() {
      // The buttons too, so a country changed from somewhere else (Saved's "Show all countries") shows on every tab.
      root.querySelectorAll<HTMLElement>('[data-country]').forEach((button) => {
        button.innerHTML = flag(prefs.country);
        button.setAttribute('aria-label', `Country: ${COUNTRY_NAME[prefs.country]}`);
      });
      menu.querySelectorAll<HTMLElement>('[data-country-choice]').forEach((option) => {
        option.setAttribute('aria-selected', String(option.dataset.countryChoice === prefs.country));
      });
    },
  };
}
