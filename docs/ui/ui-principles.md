# Sing-K UI principles

Adapted from PaySplit's `docs/ui/ui-principles.md` and `mobile-compact.md`. Decide with these first; ask Homer only if two conflict.

## The one rule
**Little text, one screen.** The number you need is the biggest thing on the screen. Every label, heading and hint must earn its place; if the screen already says it, drop it.

## Review checklist (every UI change)
1. Can you find a song and read its number without scrolling or reading a sentence?
2. Is each piece of text needed by most people most of the time? If not, remove it.
3. Does each action sit next to the thing it acts on (☆ on the row, Save on the sheet)?
4. Does it work at 390px and desktop, in light and dark? Check with screenshots.
5. Can you get back to Search from every screen and sheet without the browser back button?

## Layout
- **Header:** brand, TJ/KY switch, settings gear. Nothing else. The search box sits under it and stays on screen while the list scrolls.
- **Rows:** title (bold) and artist (grey) on the left, the number on the right in the largest row text, ☆ at the far right. One machine at a time: the switch decides which number shows. No per-row labels.
- **No section headings** over lists. Counts go in `aria-label` for screen readers, not on screen.
- **Song sheet:** title, artist, Korean/English alias, the number as one key per digit (like the remote's number pad), the other machine's number in one line, then Save and Same artist side by side.
- **Bottom nav:** Search, Artists, Top, Saved, always visible. Saved shows a count badge. Four tabs at most; a fifth way to browse goes inside a tab, not in the nav.
- **Artists** (grouping): one row per artist with a song-count pill; a tap searches that artist on the Search tab.
- **Top** (ranking): songs ranked by how often you opened them on this phone; rank number on the left, top 3 in the star colour. Same row as everywhere else.

## Controls
- **Two fixed choices = segmented control** (TJ / KY). **Three = icon tiles** (Light / Dark / Device). No dropdowns for these.
- **Sheets** (song, settings) are bottom sheets on phones and centred cards on desktop. Close with X, Escape or a tap outside. They never reload the page behind them.
- **Search is live.** The keyboard's Search key only hides the keyboard. Touching the list also hides it, so more rows fit.
- **Recent searches** appear as chips only when the box is empty, with one × to clear them.

## Phone
- Inputs are at least 16px (no iOS zoom). Touch targets at least 40px (44px on touch screens).
- Never scroll sideways: long titles end with "…" on the row and wrap on the sheet.
- Leave room for the bottom nav (64px + safe area).

## Theme
- Colours come only from the tokens at the top of `src/styles.css`. No raw colours in rules or in TypeScript markup.
- Appearance: Light, Dark, Device (default). Saved in `localStorage`; `public/theme.js` applies it before first paint; `src/ui/theme.ts` keeps it in sync.
- Text keeps 4.5:1 contrast in both themes (`tests/e2e/layout.spec.ts` checks the main screen).

## Type sizes
Four sizes as CSS variables: `--text-s` 12px, `--text-m` 14px, `--text-l` 18px, `--text-xl` 22px. Exceptions: the 16-17px search input and the number keys on the song sheet (the one hero number).

## No dead ends
- No external links, no `target="_blank"`, no raw file links.
- Every sheet has a visible Close. Every screen shows the bottom nav.
- `tests/e2e/layout.spec.ts` walks every screen and sheet on phone and desktop.
