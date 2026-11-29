// The module rules from docs/architecture.md, checked on every run, so a shortcut that would bring back
// tangled files fails here with the file and import named.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
}

/** Every relative import of a file, as a path under src/ ('ui/icons', 'core/songs', ...). */
function imports(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const found = [...text.matchAll(/(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)];
  return found.map((match) => relative(SRC, join(file, '..', match[1] ?? match[2])).replace(/\\/g, '/').replace(/\.ts$/, ''));
}

const all = files(SRC).map((path) => ({ name: relative(SRC, path).replace(/\\/g, '/').replace(/\.ts$/, ''), imports: imports(path), text: readFileSync(path, 'utf8') }));
const inside = (folder: string) => all.filter((file) => file.name.startsWith(`${folder}/`));
const broken = (list: typeof all, bad: (target: string) => boolean) => list.flatMap((file) => file.imports.filter(bad).map((target) => `${file.name} -> ${target}`));

describe('module rules (docs/architecture.md)', () => {
  it('finds the source files', () => {
    expect(all.some((file) => file.name === 'ui/app')).toBe(true);
    expect(inside('ui/tabs').length).toBeGreaterThanOrEqual(4);
  });

  it('core imports only core, and never touches the page', () => {
    expect(broken(inside('core'), (target) => !target.startsWith('core/'))).toEqual([]);
    expect(inside('core').filter((file) => /\b(document|window|localStorage)\./.test(file.text)).map((file) => file.name)).toEqual([]);
  });

  it('components never import a tab, a sheet or app.ts', () => {
    expect(broken(inside('ui/components'), (target) => /^ui\/(tabs|sheets)\//.test(target) || target === 'ui/app')).toEqual([]);
  });

  it('tabs and sheets never import each other; only app.ts knows them all', () => {
    const parts = [...inside('ui/tabs'), ...inside('ui/sheets')];
    const own = (file: string) => (target: string) => /^ui\/(tabs|sheets)\//.test(target) && target !== 'ui/tabs/tab' && !(file.startsWith('ui/tabs/') && target === file);
    expect(parts.flatMap((file) => broken([file], own(file.name)))).toEqual([]);
    const outside = all.filter((file) => file.name !== 'ui/app' && !file.name.startsWith('ui/tabs/') && !file.name.startsWith('ui/sheets/'));
    expect(broken(outside, (target) => /^ui\/(tabs|sheets)\//.test(target))).toEqual([]);
  });

  it('the worker uses only core', () => {
    expect(broken(inside('worker'), (target) => !target.startsWith('core/'))).toEqual([]);
  });
});
