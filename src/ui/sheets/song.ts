// The song sheet: title, artist, aliases, the number as one key per digit (like the remote's number pad),
// the other machine's number, then Save and Same artist.

import type { Machine, Song } from '../../core/songs';
import { MACHINE_LABEL } from '../../core/songs';
import { closeOnBackdrop, sheetHead } from '../components/sheet';
import type { App } from '../context';
import { escape } from '../html';
import { icon } from '../icons';

function keys(code: string): string {
  const long = code.length > 5 ? ' long' : '';
  return `<div class="keys${long}" aria-hidden="true">${[...code].map((digit) => `<span class="key">${digit}</span>`).join('')}</div>`;
}

export interface SongSheet {
  open(song: Song): void;
}

export function createSongSheet(app: App, sheet: HTMLDialogElement): SongSheet {
  const { prefs } = app;

  function fill(song: Song): void {
    const machine = prefs.machine;
    const other: Machine = machine === 'tj' ? 'ky' : 'tj';
    const code = song[machine];
    const saved = prefs.saved.includes(song.id);
    sheet.dataset.song = app.placeOf(song);
    sheet.innerHTML = `
      ${sheetHead('<span></span><span></span>')}
      <div class="sheet-body">
        <p class="song-title" id="song-sheet-title">${escape(song.title)}</p>
        <p class="song-artist">${escape(song.artist)}</p>
        ${song.aliases.length ? `<p class="song-aliases">${escape(song.aliases.join(' · '))}</p>` : ''}
        <div class="big-code" data-big-code>
          <div class="big-code-label">${MACHINE_LABEL[machine]}</div>
          ${code ? `${keys(code)}<span class="visually-hidden">${code}</span>` : `<div class="none">No ${MACHINE_LABEL[machine]} number</div>`}
        </div>
        <div class="other-code"><span>${MACHINE_LABEL[other]}</span><strong>${song[other] || '—'}</strong></div>
        <div class="sheet-actions">
          <button type="button" class="button${saved ? '' : ' primary'}${song.artists.length > 1 ? ' span-row' : ''}" data-sheet-star aria-pressed="${saved}">${icon('star')}<span>${saved ? 'Saved' : 'Save'}</span></button>
          ${song.artists.map((artist) => `<button type="button" class="button" data-by-artist="${artist.id}">${icon('user')}<span>${song.artists.length > 1 ? escape(artist.name) : 'Same artist'}</span></button>`).join('')}
        </div>
      </div>`;
  }

  closeOnBackdrop(sheet);
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const song = app.fromPlace(sheet.dataset.song);
    if (!song) return;
    if (target.closest('[data-sheet-star]')) {
      app.toggleStar(song);
      fill(song);
      app.render();
    } else if (target.closest<HTMLElement>('[data-by-artist]')) {
      sheet.close();
      app.showArtist(target.closest<HTMLElement>('[data-by-artist]')!.dataset.byArtist!);
    }
  });

  return {
    open(song) {
      fill(song);
      sheet.showModal();
    },
  };
}
