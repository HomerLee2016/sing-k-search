// What shows while the song list loads (the spinner lives in index.html) and when it cannot load.

export function showLoadError(root: HTMLElement, retry: () => void): void {
  root.innerHTML = `<div class="boot"><div class="empty" data-load-error><h2>Can't load songs</h2><button type="button" class="button primary" data-retry>Try again</button></div></div>`;
  root.querySelector('[data-retry]')?.addEventListener('click', () => {
    root.innerHTML = '<div class="boot" data-loading role="status" aria-label="Loading songs"><span class="spinner"></span></div>';
    retry();
  });
}
