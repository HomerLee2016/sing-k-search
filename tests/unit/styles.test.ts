// Style rules from docs/architecture.md: one CSS file per part of the screen, so two features rarely edit the
// same file, and a class name is styled from one file only (two parts once both used `.menu` and broke each other).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(__dirname, '../../src/styles');
const parts = readdirSync(DIR).filter((name) => /^\d\d-.+\.css$/.test(name)).sort();

/** Files that may restyle classes owned by other files, on purpose. */
const ADJUSTS_OTHERS = new Set(['14-touch-motion.css']);

/** Shared before this rule existed. Do not add to this list: give a new class its own component's name instead. */
const KNOWN_SHARED: Record<string, string> = {
  button: 'buttons are drawn in 11-sheet.css; 07-transfer.css dims the disabled ones',
  count: 'the Saved count (10-nav.css) and the artist song-count pill (05-song-list.css)',
  search: 'the search box (04-search-row.css) and its busy spinner (15-boot.css)',
  segments: 'segmented controls (03-shell.css), made full width in the transfer sheet',
  'sheet-body': 'the sheet body (11-sheet.css), and its full-width buttons in 07-transfer.css',
};

/** The first class of every selector in a file: the classes that file styles at the top level. */
function leadClasses(css: string): Set<string> {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Set<string>();
  for (const [, selectors] of text.matchAll(/([^{}@;]+)\{/g)) {
    for (const selector of selectors.split(',')) {
      const lead = /^\s*[a-z]*\.([\w-]+)/.exec(selector);
      if (lead) out.add(lead[1]);
    }
  }
  return out;
}

describe('styles (docs/architecture.md)', () => {
  const owners = new Map<string, string[]>();
  for (const name of parts) {
    if (ADJUSTS_OTHERS.has(name)) continue;
    for (const cls of leadClasses(readFileSync(join(DIR, name), 'utf8'))) owners.set(cls, [...(owners.get(cls) ?? []), name]);
  }

  it('index.css imports every part, in file-name order', () => {
    const index = readFileSync(join(DIR, 'index.css'), 'utf8');
    expect([...index.matchAll(/@import '\.\/([^']+)'/g)].map((match) => match[1])).toEqual(parts);
  });

  it('a class is styled at the top level from one file only', () => {
    const shared = [...owners].filter(([cls, files]) => files.length > 1 && !(cls in KNOWN_SHARED)).map(([cls, files]) => `.${cls}: ${files.join(', ')}`);
    expect(shared).toEqual([]);
  });

  it('the known shared classes are still shared (remove them from the list when they are not)', () => {
    for (const cls of Object.keys(KNOWN_SHARED)) expect(owners.get(cls)?.length, cls).toBeGreaterThan(1);
  });

  it('colours come only from the tokens', () => {
    const raw = parts.filter((name) => name !== '01-tokens.css').flatMap((name) => {
      const text = readFileSync(join(DIR, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return [...text.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g)].map((match) => `${name}: ${match[0]}`);
    });
    expect(raw).toEqual([]);
  });
});
