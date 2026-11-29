// The Saved tab's kebab button and its dropdown (Export, Import). The sheet they open, and the menu's
// open / close / keyboard handling, are in src/ui/sheets/transfer.ts.

import { icon } from '../icons';

/** The kebab button and its dropdown, to put at the end of a row on the Saved tab. */
export function savedMenuHtml(): string {
  return `<div class="menu-wrap" data-menu>
    <button type="button" class="icon-button" data-menu-button aria-haspopup="menu" aria-expanded="false" aria-controls="saved-menu" aria-label="More actions">${icon('more')}</button>
    <div class="menu" id="saved-menu" role="menu" aria-label="Saved actions" hidden>
      <button type="button" role="menuitem" data-transfer="export">${icon('download')}<span>Export</span></button>
      <button type="button" role="menuitem" data-transfer="import">${icon('upload')}<span>Import</span></button>
    </div>
  </div>`;
}
