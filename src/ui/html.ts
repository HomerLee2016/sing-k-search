// Small helpers for building markup as strings. Every bit of text from the song list, a file or the
// keyboard goes through `escape` before it is drawn.

/** Text safe to put between tags or inside a "double-quoted" attribute. */
export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** Search boxes: no autocorrect or autofill, and the keyboard's Enter key says Search. */
export const SEARCH_INPUT = 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"';
