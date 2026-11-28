import { describe, expect, it } from 'vitest';
import { addRecent, DEFAULT_PREFS, loadPrefs, MAX_RECENT, savePrefs, toggleSaved } from '../../src/core/prefs';

function memory(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [['sing-k:v1', initial]]);
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('loadPrefs', () => {
  it('starts with TJ, the device theme, and nothing saved', () => {
    expect(loadPrefs(memory())).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(undefined)).toEqual(DEFAULT_PREFS);
  });

  it('reads what was saved', () => {
    const prefs = { machine: 'ky', theme: 'dark', saved: ['a'], recent: ['b'] };
    expect(loadPrefs(memory(JSON.stringify(prefs)))).toEqual(prefs);
  });

  it('ignores bad values', () => {
    const stored = { machine: 'xx', theme: 'pink', saved: ['a', 3], recent: 'no' };
    expect(loadPrefs(memory(JSON.stringify(stored)))).toEqual({ ...DEFAULT_PREFS, saved: ['a'] });
    expect(loadPrefs(memory('not json'))).toEqual(DEFAULT_PREFS);
  });

  it('keeps at most MAX_RECENT recent searches', () => {
    const recent = Array.from({ length: 10 }, (_, i) => `q${i}`);
    expect(loadPrefs(memory(JSON.stringify({ recent }))).recent).toHaveLength(MAX_RECENT);
  });
});

describe('savePrefs', () => {
  it('writes JSON', () => {
    const storage = memory();
    savePrefs(storage, { ...DEFAULT_PREFS, machine: 'ky' });
    expect(loadPrefs(storage).machine).toBe('ky');
  });

  it('does not throw when storage is full or missing', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    expect(() => savePrefs(full, DEFAULT_PREFS)).not.toThrow();
    expect(() => savePrefs(undefined, DEFAULT_PREFS)).not.toThrow();
  });
});

describe('toggleSaved', () => {
  it('adds to the front, or removes', () => {
    expect(toggleSaved(['a'], 'b')).toEqual(['b', 'a']);
    expect(toggleSaved(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('addRecent', () => {
  it('puts the newest first without repeats, ignoring case', () => {
    expect(addRecent(['IU', 'bts'], ' BTS ')).toEqual(['BTS', 'IU']);
  });

  it('ignores an empty search', () => {
    expect(addRecent(['a'], '  ')).toEqual(['a']);
  });

  it('keeps at most MAX_RECENT', () => {
    const many = Array.from({ length: MAX_RECENT }, (_, i) => `q${i}`);
    expect(addRecent(many, 'new')).toHaveLength(MAX_RECENT);
  });
});
