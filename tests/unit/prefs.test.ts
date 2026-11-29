import { describe, expect, it } from 'vitest';
import { addOpen, addRecent, addViewed, DEFAULT_PREFS, loadPrefs, MAX_RECENT, MAX_VIEWED, savePrefs, toggleSaved } from '../../src/core/prefs';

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
    const prefs = { machine: 'ky', theme: 'dark', textSize: 'large', country: 'HK', saved: ['a'], recent: ['b'], opens: { a: 2 }, viewed: ['a'] };
    expect(loadPrefs(memory(JSON.stringify(prefs)))).toEqual(prefs);
  });

  it('ignores bad values', () => {
    const stored = { machine: 'xx', theme: 'pink', textSize: 'huge', saved: ['a', 3], recent: 'no', opens: ['x'] };
    expect(loadPrefs(memory(JSON.stringify(stored)))).toEqual({ ...DEFAULT_PREFS, saved: ['a'] });
    expect(loadPrefs(memory('not json'))).toEqual(DEFAULT_PREFS);
    const opens = { ok: 3, zero: 0, minus: -1, half: 1.5, text: 'x' };
    expect(loadPrefs(memory(JSON.stringify({ opens }))).opens).toEqual({ ok: 3 });
    expect(loadPrefs(memory(JSON.stringify({ opens: null }))).opens).toEqual({});
  });

  it('older saved data without a last-opened list still loads, and a broken or long one is cleaned', () => {
    expect(loadPrefs(memory(JSON.stringify({ opens: { a: 2 } })))).toEqual({ ...DEFAULT_PREFS, opens: { a: 2 } });
    expect(loadPrefs(memory(JSON.stringify({ viewed: 'no' }))).viewed).toEqual([]);
    expect(loadPrefs(memory(JSON.stringify({ viewed: ['a', 3, 'b'] }))).viewed).toEqual(['a', 'b']);
    const many = Array.from({ length: MAX_VIEWED + 5 }, (_, i) => `s${i}`);
    expect(loadPrefs(memory(JSON.stringify({ viewed: many }))).viewed).toHaveLength(MAX_VIEWED);
  });

  it('falls back to all countries for an unknown country', () => {
    expect(loadPrefs(memory(JSON.stringify({ country: 'XX' }))).country).toBe('all');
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

describe('addViewed', () => {
  it('puts a song first without repeats, keeps at most MAX_VIEWED, and leaves the old list alone', () => {
    const before = ['a', 'b'];
    expect(addViewed(before, 'b')).toEqual(['b', 'a']);
    expect(addViewed(before, 'c')).toEqual(['c', 'a', 'b']);
    expect(before).toEqual(['a', 'b']);
    const many = Array.from({ length: MAX_VIEWED }, (_, i) => `s${i}`);
    expect(addViewed(many, 'new')).toHaveLength(MAX_VIEWED);
    expect(addViewed(many, 'new')[0]).toBe('new');
  });
});

describe('addOpen', () => {
  it('counts opens per song without changing the old map', () => {
    const before = { a: 1 };
    expect(addOpen(before, 'a')).toEqual({ a: 2 });
    expect(addOpen(before, 'b')).toEqual({ a: 1, b: 1 });
    expect(before).toEqual({ a: 1 });
  });
});
