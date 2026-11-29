// Puts the app together: the shell, the four tabs, the sheets, and the few actions that cross between them.
// Each part lives in its own file (see docs/architecture.md). Adding a tab, sheet or control should mean a new
// file plus a line here, not edits inside another part.

import type { Aliases } from '../core/aliases';
import { addOpen, toggleSaved } from '../core/prefs';
import type { SongList } from '../core/songs';
import { mountCountry } from './components/country';
import { handleRowClick } from './components/song-list';
import { createToast } from './components/toast';
import { createApp, type Route } from './context';
import { createFit, type Fit } from './fit';
import type { SearchClient } from './search-client';
import { createArtistSheet } from './sheets/artist';
import { createSettingsSheet } from './sheets/settings';
import { createSongSheet } from './sheets/song';
import { createTransfer } from './sheets/transfer';
import { mountMachineSwitch, shellHtml, syncShell } from './shell';
import { createArtistsTab } from './tabs/artists';
import { createSavedTab } from './tabs/saved';
import { createSearchTab, searchHeader } from './tabs/search';
import type { Tab } from './tabs/tab';
import { createTopTab } from './tabs/top';
import { applyTextSize, applyTheme, followDevice } from './theme';

export function startApp(root: HTMLElement, list: SongList, searcher: SearchClient, aliases?: Aliases): void {
  let fit: Fit | undefined;
  const app = createApp(root, list, () => fit!.rows(), aliases);
  const { prefs } = app;

  applyTheme(prefs.theme);
  applyTextSize(prefs.textSize);
  followDevice(() => prefs.theme);

  root.innerHTML = shellHtml(app, searchHeader(app));
  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const content = $<HTMLElement>('#content');
  fit = createFit(root, content, () => app.render());

  const search = createSearchTab(app, searcher, content);
  const transfer = createTransfer({ content, sheet: $<HTMLDialogElement>('#transfer-sheet'), prefs, songs: app.songs, savedSongs: app.savedSongs, changed: () => (app.persist(), app.render()) });
  const tabs: Record<Route, Tab> = {
    search,
    artists: createArtistsTab(app, content),
    top: createTopTab(app),
    saved: createSavedTab(app, transfer),
  };
  const tab = () => tabs[app.route()];
  const songSheet = createSongSheet(app, $<HTMLDialogElement>('#song-sheet'));
  const artistSheet = createArtistSheet(app, $<HTMLDialogElement>('#artist-sheet'));
  const settingsSheet = createSettingsSheet(app, $<HTMLDialogElement>('#settings-sheet'));
  const country = mountCountry(app, () => {
    search.pager.reset();
    tabs.artists.pager.reset();
    if (app.route() === 'search') search.refresh();
    app.render();
  });

  app.render = () => {
    search.sync();
    country.sync();
    const html = tab().view();
    if (html !== undefined) {
      content.innerHTML = html;
      content.dataset.query = search.answered();
    }
    syncShell(app);
  };
  app.refit = () => fit!.refit();
  app.toast = createToast($<HTMLElement>('.toast'));
  app.toggleStar = (song) => {
    const was = prefs.saved.includes(song.id);
    prefs.saved = toggleSaved(prefs.saved, song.id);
    app.persist();
    app.toast(was ? 'Removed from Saved' : 'Saved');
  };
  app.openSong = (song) => {
    if (app.route() === 'search') search.remember();
    prefs.opens = addOpen(prefs.opens, song.id);
    app.persist();
    songSheet.open(song);
  };
  app.openArtist = (name) => artistSheet.open(name);
  app.showArtist = (name) => {
    if (app.route() !== 'search') location.hash = '#/';
    search.setQuery(name);
  };

  $<HTMLButtonElement>('[data-open-settings]').addEventListener('click', () => settingsSheet.open());
  mountMachineSwitch(app, () => app.render());

  // Taps in the page area: the tab's own controls, then a row's star or the row, then the tab's pager.
  content.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (tab().click?.(target)) return;
    if (handleRowClick(app, target, () => app.render())) return;
    const { pager } = tab();
    if (pager.handle(target)) {
      app.render();
      pager.focus(content);
      window.scrollTo({ top: 0 });
    }
  });
  content.addEventListener('input', (event) => tab().input?.(event.target as HTMLElement));
  // The keyboard's Search key only hides the keyboard; results are already live.
  content.addEventListener('submit', (event) => {
    event.preventDefault();
    (event.target as HTMLElement).querySelector('input')?.blur();
  });

  // A new tab closes every sheet and starts at the top.
  window.addEventListener('hashchange', () => {
    root.querySelectorAll('dialog').forEach((sheet) => sheet.close());
    app.render();
    window.scrollTo({ top: 0 });
  });

  app.render();
  app.refit();
  if (window.matchMedia('(pointer: fine)').matches) $<HTMLInputElement>('#q').focus();
}
