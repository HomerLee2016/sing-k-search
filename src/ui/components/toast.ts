// A short message at the bottom of the screen ("Saved"), gone after a moment.
// It is a popover, so it sits in the top layer above an open sheet: a song saved inside the artist modal
// shows its message there, instead of waiting behind the modal and appearing after it closes.

export function createToast(box: HTMLElement, ms = 1800): (text: string) => void {
  let timer = 0;
  const hide = () => {
    box.hidden = true;
    if (box.matches(':popover-open')) box.hidePopover();
  };
  return (text) => {
    box.textContent = text;
    box.hidden = false;
    // A popover must be shown again to rise above a sheet opened after it. Browsers without popovers just show the box.
    if (box.matches?.(':popover-open')) box.hidePopover();
    box.showPopover?.();
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, ms);
  };
}
