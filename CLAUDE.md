# Response format

- Start every answer with a short TLDR in point form that directly answers the question.
- Mark anything that needs Homer's input with **Needs your input:**, in a short list at the top.

# Docs and lessons learnt

For every thread and PR, check the work against the docs so lessons are kept.

- Before starting, read the relevant docs: `docs/data-principles.md`, `docs/architecture.md`, `docs/uiux.md`, this file.
- Put each lesson in the matching doc: data rules and gotchas -> `docs/data-principles.md`; UI decisions -> `docs/uiux.md`; structure -> `docs/architecture.md`; working rules -> this file.
- Before calling a PR ready, ask: is there a new rule, bug cause, data gotcha, owner decision or mistake to avoid? Update the doc in the SAME PR.
- Say in the PR description which doc was updated, or that there is nothing to add.
- If the work contradicts a doc, follow the doc, or update the doc and tell Homer.
- Check a claim against the real file or the app's own code before saying it (a layout "can't be read", a count of songs). If it was wrong, say so and fix the doc.
- On a cloud branch that is behind `main` or has a stale remote commit, merge instead of replaying a long history; keep the current files.

# Project at a glance

- Static, mobile-first TypeScript app to look up Korean karaoke (TJ / KY) song numbers. Vite, no framework, no server.
- `data/songs.csv`: the song list, edited by hand by Homer. Format in `README.md`. Keep it simple; never add required columns without asking. Before adding or merging songs, artists or countries, read `docs/data-principles.md` (identity, artist mapping, how not to duplicate, what to do on conflicts).
- `src/core/`: pure logic (CSV, song checks, Hangul, search, filters, paging, prefs). `src/ui/`: DOM, split into `tabs/`, `sheets/`, `components/`; `app.ts` only wires them. `src/styles/`: one CSS file per part. `public/`: icons, manifest, service worker, `theme.js`.
- Read `docs/architecture.md` before adding a file: it says where a change goes. Its rules are tests (`tests/unit/architecture.test.ts`, `tests/unit/styles.test.ts`).
- CI: `.github/workflows/tests.yml` runs on every PR and push to `main`.

# Tests and checks

Run in this order after any change (same as CI):

- `npm run typecheck`
- `npm run test:coverage`: Vitest; coverage of `src/core/` must stay 100%. Every new core function needs a test. Unit tests (`tests/unit/`) never read the real data in `data/`: they use inline text or `tests/fixtures/`. Checks on the real files (`data/*.csv has no mistakes`, owner examples) live in `tests/data/` and run in the same command (owner rule, 5 Dec).
- `npm run build`
- `npx playwright test`: phone (Pixel 7) and desktop projects. Add a test for every new screen, sheet or way to do a job.
- Report each result. If tests fail, show the failing tests.

# Data rules

- Never invent song numbers. Unknown numbers stay empty.
- A bad row must fail the `data/songs.csv has no mistakes` test with its line number.
- Song ids are title + artist; saved songs are stored by id in `localStorage` (`sing-k:v1`).

# UI design

- Read `docs/ui/ui-principles.md` before changing a screen. `docs/uiux.md` has the reasons and lessons behind past decisions; update it in the same PR when a UI decision is made or an item's status changes.
- Homer's rule: little text, one screen, no scrolling where possible.
- For UI changes, screenshot each changed screen at phone width (390px) in light and dark, plus desktop, and share them in the chat thread. Never commit screenshots.

# Branches and PRs

- One PR per piece of work; list the issues it closes, one `Closes #N` per line.
- Use a meaningful branch name that says the work, as `type/short-description` (e.g. `fix/clear-search-chip`, `data/tj-20000-countries`, `docs/claude-md-branch-names`). No hash or random suffixes. If the environment fixes the branch name (cloud threads are limited to `claude/project-thread-xxxx`), use it, say so in the PR description, and make the PR title carry the meaning.
- Before pushing, check against the latest `main` and rebase if behind.
