// What the app remembers on this phone: machine, theme, saved songs and recent searches.
// Stored in localStorage; every read and write survives a blocked or full storage.

import type { Machine } from './songs';

export type Theme = 'light' | 'dark' | 'device';
export const THEMES: readonly Theme[] = ['light', 'dark', 'device'];

/** How many recent searches to keep. */
export const MAX_RECENT = 6;

const KEY = 'sing-k:v1';

export interface Prefs {
  machine: Machine;
  theme: Theme;
  /** Song ids, newest saved first. */
  saved: string[];
  recent: string[];
}

export const DEFAULT_PREFS: Prefs = { machine: 'tj', theme: 'device', saved: [], recent: [] };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function loadPrefs(storage: StorageLike | undefined): Prefs {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? '{}') as Partial<Record<keyof Prefs, unknown>>;
    return {
      machine: raw.machine === 'ky' ? 'ky' : 'tj',
      theme: THEMES.includes(raw.theme as Theme) ? (raw.theme as Theme) : DEFAULT_PREFS.theme,
      saved: strings(raw.saved),
      recent: strings(raw.recent).slice(0, MAX_RECENT),
    };
  } catch {
    return { ...DEFAULT_PREFS, saved: [], recent: [] };
  }
}

export function savePrefs(storage: StorageLike | undefined, prefs: Prefs): void {
  try {
    storage?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Private mode or full storage: the app still works for this visit.
  }
}

/** Adds or removes a saved song. Returns the new list. */
export function toggleSaved(saved: string[], id: string): string[] {
  return saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
}

/** Puts a search at the front of the recent list, without repeats. */
export function addRecent(recent: string[], query: string): string[] {
  const text = query.trim();
  if (!text) return recent;
  return [text, ...recent.filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, MAX_RECENT);
}
