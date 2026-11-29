// Export and import of Saved songs: the kebab menu on the Saved tab, and one sheet for both jobs.
// The logic is in src/core/transfer.ts. This file reads the chosen file, draws the result and saves the download.
// Everything a file or paste holds is treated as untrusted: only numbers are used, and all text drawn is escaped.

import type { Prefs } from '../core/prefs';
import { MACHINE_LABEL, MACHINES, type Machine, type Song } from '../core/songs';
import { buildExport, exportFileName, importNumbers, MAX_IMPORT_CHARS, parseExportFile, parseNumberList, TOO_BIG, type ParsedImport } from '../core/transfer';
import { icon } from './icons';

type Kind = 'export' | 'import';
type Mode = 'file' | 'list';

interface State {
  kind: Kind;
  machine: Machine;
  mode: Mode;
  /** What was typed or pasted, kept while the sheet redraws. */
  text: string;
}

export interface TransferDeps {
  /** The element that holds the Saved menu (it sits in the header, beside the search box). */
  content: HTMLElement;
  sheet: HTMLDialogElement;
  prefs: Prefs;
  /** Saved songs that are in the song list, in saved order. */
  savedSongs(): Song[];
  songs: readonly Song[];
  /** Called after Saved changed: save it and redraw. */
  changed(): void;
}

/** How many unknown numbers an import result lists before "and N more". */
const SHOW_UNKNOWN = 6;

const text = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The kebab button and its dropdown, in the Saved search row (the column of the country button on other tabs). */
export function savedMenuHtml(): string {
  return `<div class="menu-wrap" data-menu>
    <button type="button" class="icon-button" data-menu-button aria-haspopup="menu" aria-expanded="false" aria-controls="saved-menu" aria-label="More actions">${icon('more')}</button>
    <div class="menu" id="saved-menu" role="menu" aria-label="Saved actions" hidden>
      <button type="button" role="menuitem" data-transfer="export">${icon('download')}<span>Export</span></button>
      <button type="button" role="menuitem" data-transfer="import">${icon('upload')}<span>Import</span></button>
    </div>
  </div>`;
}

export function createTransfer(deps: TransferDeps): { handle(target: Element): boolean } {
  const { content, sheet, prefs } = deps;
  let state: State = { kind: 'export', machine: 'tj', mode: 'file', text: '' };

  const menu = () => content.querySelector<HTMLElement>('[data-menu]');
  const menuButton = () => content.querySelector<HTMLButtonElement>('[data-menu-button]');
  const popup = () => content.querySelector<HTMLElement>('.menu');
  const items = () => [...(popup()?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  const isMenuOpen = () => popup()?.hidden === false;

  function setMenu(open: boolean, focus: 'first' | 'button' | 'none' = 'none'): void {
    const list = popup();
    if (!list) return;
    list.hidden = !open;
    menuButton()?.setAttribute('aria-expanded', String(open));
    if (open && focus === 'first') items()[0]?.focus();
    if (!open && focus === 'button') menuButton()?.focus();
  }

  // The dropdown closes on Escape, Tab, or a tap anywhere else.
  document.addEventListener('click', (event) => {
    if (isMenuOpen() && !(event.target as Element).closest('[data-menu]')) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (!isMenuOpen()) return;
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenu(false, 'button');
    } else if (event.key === 'Tab') {
      setMenu(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list[next]?.focus();
    }
  });

  const status = () => sheet.querySelector<HTMLElement>('[data-transfer-status]');
  const say = (html: string) => {
    const box = status();
    if (box) box.innerHTML = html;
  };
  const label = () => MACHINE_LABEL[state.machine];

  function segments(name: string, aria: string, choices: { id: string; label: string }[], current: string): string {
    const buttons = choices.map((choice) => `<button type="button" data-${name}="${choice.id}" aria-pressed="${choice.id === current}">${choice.label}</button>`);
    return `<div class="segments wide" role="group" aria-label="${aria}">${buttons.join('')}</div>`;
  }

  function fill(focus?: string): void {
    const exporting = state.kind === 'export';
    const picks = [
      segments('tm-machine', 'Karaoke machine', MACHINES.map((id) => ({ id, label: MACHINE_LABEL[id] })), state.machine),
      segments('tm-mode', exporting ? 'Export as' : 'Import from', [{ id: 'file', label: 'File' }, { id: 'list', label: exporting ? 'Numbers' : 'Paste' }], state.mode),
    ].join('');
    sheet.innerHTML = `
      <div class="sheet-head">
        <button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button>
        <h2 id="transfer-title">${exporting ? 'Export Saved' : 'Import to Saved'}</h2><span></span>
      </div>
      <div class="sheet-body">
        <div class="picks">${picks}</div>
        ${exporting ? exportBody() : importBody()}
        <div class="transfer-status" data-transfer-status role="status" aria-live="polite"></div>
      </div>`;
    if (focus) sheet.querySelector<HTMLElement>(focus)?.focus();
  }

  function exportBody(): string {
    const out = buildExport(deps.savedSongs(), state.machine);
    const count = out.numbers.length;
    const left = out.omitted ? ` ${out.omitted} left out: no ${label()} number.` : '';
    const note = count === 0 ? `No ${label()} numbers to export.${left}` : `${count} ${count === 1 ? 'song' : 'songs'}.${left}`;
    const off = count === 0 ? ' disabled' : '';
    const action =
      state.mode === 'file'
        ? `<button type="button" class="button primary" data-save-file${off}>${icon('download')}<span>Save file</span></button>`
        : `<textarea class="numbers" readonly rows="6" aria-label="${label()} song numbers" data-numbers>${out.numbers.join('\n')}</textarea>
           <button type="button" class="button primary" data-copy${off}>${icon('copy')}<span>Copy numbers</span></button>`;
    return `<p class="transfer-note" data-transfer-note>${text(note)}</p>${action}`;
  }

  function importBody(): string {
    if (state.mode === 'file') {
      return `<label class="button primary file-pick">${icon('upload')}<span>Choose file</span><input type="file" class="visually-hidden" accept=".json,application/json" data-file aria-label="Choose a Sing-K file" /></label>`;
    }
    const empty = state.text.trim() === '' ? ' disabled' : '';
    return `<textarea class="numbers" rows="6" aria-label="${label()} song numbers to add" placeholder="Paste ${label()} numbers" data-paste autocomplete="off" autocapitalize="off" spellcheck="false">${text(state.text)}</textarea>
      <button type="button" class="button primary" data-import-add${empty}>${icon('upload')}<span>Add to Saved</span></button>`;
  }

  function open(kind: Kind): void {
    state = { kind, machine: prefs.machine, mode: 'file', text: '' };
    fill();
    sheet.showModal();
  }

  function showResult(parsed: ParsedImport): void {
    if (!parsed.ok) return say(`<p class="notice error" role="alert">${text(parsed.error)}</p>`);
    const machine = parsed.machine ?? state.machine;
    if (machine !== state.machine) {
      state.machine = machine;
      sheet.querySelectorAll<HTMLElement>('[data-tm-machine]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tmMachine === machine)));
    }
    if (parsed.numbers.length === 0) return say(`<p class="notice error">No numbers found.</p>`);
    const done = importNumbers(deps.songs, prefs.saved, machine, parsed.numbers);
    if (done.added > 0) {
      prefs.saved = done.saved;
      deps.changed();
    }
    const stat = (n: number, name: string) => `<div><strong>${n}</strong><span>${name}</span></div>`;
    const notes: string[] = [];
    if (done.unknown.length) {
      const more = done.unknown.length - SHOW_UNKNOWN;
      notes.push(`Not found on ${MACHINE_LABEL[machine]}: ${text(done.unknown.slice(0, SHOW_UNKNOWN).join(', '))}${more > 0 ? ` and ${more} more` : ''}.`);
    }
    if (parsed.invalid) notes.push(`${parsed.invalid} ${parsed.invalid === 1 ? 'entry was' : 'entries were'} not a number.`);
    say(`<div class="stats" data-import-result>${stat(done.added, 'Added')}${stat(done.already, 'Already saved')}${stat(done.unknown.length, 'Not found')}</div>${notes.map((note) => `<p class="transfer-note">${note}</p>`).join('')}`);
  }

  async function readFile(file: File): Promise<void> {
    // A byte is at most one character here, and a character at most 3 bytes: bigger files are not read at all.
    if (file.size > MAX_IMPORT_CHARS * 3) return showResult({ ok: false, error: TOO_BIG });
    let body: string;
    try {
      body = await file.text();
    } catch {
      return showResult({ ok: false, error: 'Could not read that file.' });
    }
    showResult(parseExportFile(body));
  }

  async function copy(): Promise<void> {
    const box = sheet.querySelector<HTMLTextAreaElement>('[data-numbers]');
    if (!box) return;
    try {
      await navigator.clipboard.writeText(box.value);
      say('Copied.');
    } catch {
      // No clipboard permission (or an old browser): select the text so the person can copy it by hand.
      box.focus();
      box.select();
      say('Select the numbers and copy them.');
    }
  }

  function saveFile(): void {
    const out = buildExport(deps.savedSongs(), state.machine);
    const url = URL.createObjectURL(new Blob([out.json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFileName(state.machine);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(`Saved ${link.download}`);
  }

  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const machine = target.closest<HTMLElement>('[data-tm-machine]');
    const mode = target.closest<HTMLElement>('[data-tm-mode]');
    if (machine) {
      state.machine = machine.dataset.tmMachine as Machine;
      fill(`[data-tm-machine="${state.machine}"]`);
    } else if (mode) {
      state.mode = mode.dataset.tmMode as Mode;
      fill(`[data-tm-mode="${state.mode}"]`);
    } else if (target.closest('[data-save-file]')) saveFile();
    else if (target.closest('[data-copy]')) void copy();
    else if (target.closest('[data-import-add]')) {
      showResult(parseNumberList(state.text));
      state.text = '';
      const box = sheet.querySelector<HTMLTextAreaElement>('[data-paste]');
      if (box) box.value = '';
      sheet.querySelector<HTMLButtonElement>('[data-import-add]')?.setAttribute('disabled', '');
    }
  });
  sheet.addEventListener('input', (event) => {
    const box = (event.target as HTMLElement).closest<HTMLTextAreaElement>('[data-paste]');
    if (!box) return;
    state.text = box.value;
    sheet.querySelector<HTMLButtonElement>('[data-import-add]')!.disabled = box.value.trim() === '';
  });
  sheet.addEventListener('change', (event) => {
    const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-file]');
    const file = input?.files?.[0];
    if (!input || !file) return;
    void readFile(file).then(() => (input.value = '')); // so choosing the same file again still counts
  });
  // Back on the Saved tab, focus returns to the kebab button that opened the sheet.
  sheet.addEventListener('close', () => menuButton()?.focus());

  return {
    /** A click on the menu button or an item. True when it was the menu button or one of its items. */
    handle(target) {
      if (target.closest('[data-menu-button]')) {
        setMenu(!isMenuOpen(), 'first');
        return true;
      }
      const item = target.closest<HTMLElement>('[data-transfer]');
      if (!item || !menu()?.contains(item)) return false;
      setMenu(false);
      open(item.dataset.transfer as Kind);
      return true;
    },
  };
}
