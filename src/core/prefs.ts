// What the app remembers on this phone: machine, theme, text size, saved songs and recent searches.
// Stored in localStorage; every read and write survives a blocked or full storage.

import { COUNTRY_CHOICES, type CountryChoice } from './countries';
import type { Machine } from './songs';

export type Theme = 'light' | 'dark' | 'device';
export const THEMES: readonly Theme[] = ['light', 'dark', 'device'];

export type TextSize = 'small' | 'medium' | 'large';
export const TEXT_SIZES: readonly TextSize[] = ['small', 'medium', 'large'];

/** How many recent searches to keep. */
export const MAX_RECENT = 6;
/** How many opened songs the Recent tab remembers. */
export const MAX_VIEWED = 200;

const KEY = 'sing-k:v1';

export interface Prefs {
  machine: Machine;
  theme: Theme;
  textSize: TextSize;
  /** The country button: `all` shows every country. */
  country: CountryChoice;
  /** Song ids, newest saved first. */
  saved: string[];
  recent: string[];
  /** How many times each song was opened on this phone (song id -> count), for the Top tab. */
  opens: Record<string, number>;
  /** Song ids opened on this phone, newest first, for the Recent tab. Added later: older saved data has none. */
  viewed: string[];
}

export const DEFAULT_PREFS: Prefs = { machine: 'tj', theme: 'device', textSize: 'medium', country: 'all', saved: [], recent: [], opens: {}, viewed: [] };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function counts(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, count] of Object.entries(value)) {
      if (Number.isInteger(count) && (count as number) > 0) out[key] = count as number;
    }
  }
  return out;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function loadPrefs(storage: StorageLike | undefined): Prefs {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? '{}') as Partial<Record<keyof Prefs, unknown>>;
    return {
      machine: raw.machine === 'ky' ? 'ky' : 'tj',
      theme: THEMES.includes(raw.theme as Theme) ? (raw.theme as Theme) : DEFAULT_PREFS.theme,
      textSize: TEXT_SIZES.includes(raw.textSize as TextSize) ? (raw.textSize as TextSize) : DEFAULT_PREFS.textSize,
      country: COUNTRY_CHOICES.includes(raw.country as CountryChoice) ? (raw.country as CountryChoice) : DEFAULT_PREFS.country,
      saved: strings(raw.saved),
      recent: strings(raw.recent).slice(0, MAX_RECENT),
      opens: counts(raw.opens),
      viewed: strings(raw.viewed).slice(0, MAX_VIEWED),
    };
  } catch {
    return { ...DEFAULT_PREFS, saved: [], recent: [], opens: {}, viewed: [] };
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

/** Puts a song at the front of the viewed list, without repeats. */
export function addViewed(viewed: string[], id: string): string[] {
  return [id, ...viewed.filter((item) => item !== id)].slice(0, MAX_VIEWED);
}

/** Counts one more open of a song. Returns a new map. */
export function addOpen(opens: Record<string, number>, id: string): Record<string, number> {
  return { ...opens, [id]: (opens[id] ?? 0) + 1 };
}
