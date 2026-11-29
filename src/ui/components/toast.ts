// A short message at the bottom of the screen ("Saved"), gone after a moment.

export function createToast(box: HTMLElement, ms = 1800): (text: string) => void {
  let timer = 0;
  return (text) => {
    box.textContent = text;
    box.hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (box.hidden = true), ms);
  };
}
