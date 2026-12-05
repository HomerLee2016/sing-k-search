// Song ids are numbers (see `songId` in songs.ts), but saved songs and open counts written before that were stored by
// title + artist. This reads both: a number id of either machine, or an old title + artist id, and gives the song's
// current id. Run once when the app starts, so what was saved keeps working after a title, an artist or a number changes.

import type { Aliases } from './aliases';
import type { Prefs } from './prefs';
import { legacySongId, machineId, MACHINES, type Song } from './songs';
import { normalize } from './songlist';

/** Shortest name that may stand for another by being part of it (`아이유` in `아이유iu`). */
const MIN_PART = 2;

function sameArtist(old: string, current: string, aliases: Aliases | undefined): boolean {
  const a = normalize(old);
  const b = normalize(current);
  if (a === b) return true;
  if (a.length >= MIN_PART && b.length >= MIN_PART && (a.includes(b) || b.includes(a))) return true;
  const groups = aliases?.get(a);
  const others = aliases?.get(b);
  return groups !== undefined && others !== undefined && others.some((group) => groups.includes(group));
}

/** Turns any id ever stored into the song's current id, or `undefined` when no song matches.
 * An old title + artist id is matched on the title first, then on the artist as it was written before it was tidied:
 * the same name ignoring case and punctuation, one name inside the other, or the same alias group.
 * Several rows of the same title and artist (twins) match the first one. A title only one song has matches even if the
 * artist cannot be recognised; several songs of that title by other artists match none. */
export function createIdResolver(songs: readonly Song[], aliases?: Aliases): (id: string) => string | undefined {
  const byNumber = new Map<string, Song>();
  for (const song of songs) for (const machine of MACHINES) if (song[machine]) byNumber.set(machineId(machine, song[machine]), song);
  let legacy: Map<string, Song> | undefined;
  let byTitle: Map<string, Song[]> | undefined;

  return (id) => {
    const direct = byNumber.get(id);
    if (direct) return direct.id;
    const split = id.indexOf('\u0000');
    if (split < 0) return undefined;

    if (!legacy || !byTitle) {
      legacy = new Map();
      // Twins (same title + artist, different codes): the first row stands for an old save, so the answer does not change.
      for (const song of songs) {
        const old = legacySongId(song.title, song.artist);
        if (!legacy.has(old)) legacy.set(old, song);
      }
      byTitle = new Map();
      for (const song of songs) {
        const key = normalize(song.title);
        byTitle.set(key, [...(byTitle.get(key) ?? []), song]);
      }
    }
    const exact = legacy.get(id);
    if (exact) return exact.id;
    const candidates = byTitle.get(normalize(id.slice(0, split))) ?? [];
    const artist = id.slice(split + 1);
    const same = candidates.filter((song) => sameArtist(artist, song.artist, aliases));
    // Twins (a TJ row and a KY-only row of one song, since the KY numbers were added) match together: the first stands for the old save.
    if (same.length > 0) return same[0].id;
    return candidates.length === 1 ? candidates[0].id : undefined;
  };
}

export interface MovedPrefs {
  saved: string[];
  opens: Record<string, number>;
  viewed: string[];
  /** False when every id was already current, so nothing needs writing. */
  changed: boolean;
}

/** Gives saved songs and open counts their current ids. Order is kept, two ids that turn out to be one song become one
 * (open counts add up), and an id that matches no song is kept as it is: it may match after the next song list update. */
export function moveToCurrentIds(prefs: Pick<Prefs, 'saved' | 'opens' | 'viewed'>, resolve: (id: string) => string | undefined): MovedPrefs {
  const saved: string[] = [];
  const seen = new Set<string>();
  for (const id of prefs.saved) {
    const now = resolve(id) ?? id;
    if (!seen.has(now)) {
      seen.add(now);
      saved.push(now);
    }
  }
  const viewed: string[] = [];
  const seenViewed = new Set<string>();
  for (const id of prefs.viewed) {
    const now = resolve(id) ?? id;
    if (!seenViewed.has(now)) {
      seenViewed.add(now);
      viewed.push(now);
    }
  }
  const opens: Record<string, number> = {};
  for (const [id, count] of Object.entries(prefs.opens)) {
    const now = resolve(id) ?? id;
    opens[now] = (opens[now] ?? 0) + count;
  }
  const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((id, at) => id === b[at]);
  const changed = !sameList(saved, prefs.saved) || !sameList(viewed, prefs.viewed) || JSON.stringify(opens) !== JSON.stringify(prefs.opens);
  return { saved, opens, viewed, changed };
}
