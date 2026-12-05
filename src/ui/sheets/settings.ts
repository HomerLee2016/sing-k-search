// The settings sheet: Appearance and Text size as icon tiles, then the date the song list was last updated, the disclaimer and the data credit.

import { TEXT_SIZES, THEMES, type TextSize, type Theme } from '../../core/prefs';
import { closeOnBackdrop, sheetHead } from '../components/sheet';
import type { App } from '../context';
import { icon, type IconName } from '../icons';
import { applyTextSize, applyTheme } from '../theme';

const SIZE_TILE: Record<TextSize, { label: string; icon: IconName }> = {
  small: { label: 'Small', icon: 'textSmall' },
  medium: { label: 'Medium', icon: 'textMedium' },
  large: { label: 'Large', icon: 'textLarge' },
};

const THEME_TILE: Record<Theme, { label: string; icon: IconName }> = {
  light: { label: 'Light', icon: 'sun' },
  dark: { label: 'Dark', icon: 'moon' },
  device: { label: 'Device', icon: 'phone' },
};

export function createSettingsSheet(app: App, sheet: HTMLDialogElement): { open(): void } {
  const { prefs } = app;

  function fill(): void {
    sheet.innerHTML = `
      ${sheetHead('<h2 id="settings-title">Settings</h2><span></span>')}
      <div class="sheet-body">
        <span class="field-label" id="theme-label">Appearance</span>
        <div class="tiles" role="radiogroup" aria-labelledby="theme-label">
          ${THEMES.map((theme) => `<button type="button" class="tile" role="radio" data-theme-choice="${theme}" aria-checked="${prefs.theme === theme}">${icon(THEME_TILE[theme].icon)}<span>${THEME_TILE[theme].label}</span></button>`).join('')}
        </div>
        <span class="field-label" id="size-label">Text size</span>
        <div class="tiles" role="radiogroup" aria-labelledby="size-label">
          ${TEXT_SIZES.map((size) => `<button type="button" class="tile" role="radio" data-size-choice="${size}" aria-checked="${prefs.textSize === size}">${icon(SIZE_TILE[size].icon)}<span>${SIZE_TILE[size].label}</span></button>`).join('')}
        </div>
        <div class="about" data-about>
          <p data-data-updated>Song list updated ${__DATA_UPDATED__}</p>
          <p>Unofficial, non-commercial fan tool. Not affiliated with TJ Media or Keumyoung (KY).</p>
          <p>Numbers come from community sources: Namu Wiki (CC BY-NC-SA 2.0 KR) and karaoke-codes by benjiminii (MIT). They may be wrong or out of date. Check on the machine or in the official TJ / KY app.</p>
          <p>Please do not scrape or bulk-copy the song list. Reuse of the Namu Wiki data must follow its licence: credit, non-commercial, share alike.</p>
          <p>Song titles, artist names and trademarks belong to their owners.</p>
          <p>Takedown or corrections: open an issue at github.com/HomerLee2016/sing-k-search/issues</p>
        </div>
      </div>`;
  }

  closeOnBackdrop(sheet);
  sheet.addEventListener('click', (event) => {
    const size = (event.target as HTMLElement).closest<HTMLElement>('[data-size-choice]');
    if (size) {
      prefs.textSize = size.dataset.sizeChoice as TextSize;
      app.persist();
      applyTextSize(prefs.textSize);
      fill();
      sheet.querySelector<HTMLElement>(`[data-size-choice="${prefs.textSize}"]`)?.focus();
      app.refit();
      return;
    }
    const choice = (event.target as HTMLElement).closest<HTMLElement>('[data-theme-choice]');
    if (!choice) return;
    prefs.theme = choice.dataset.themeChoice as Theme;
    app.persist();
    applyTheme(prefs.theme);
    fill();
    sheet.querySelector<HTMLElement>(`[data-theme-choice="${prefs.theme}"]`)?.focus();
  });

  return {
    open() {
      fill();
      sheet.showModal();
    },
  };
}
