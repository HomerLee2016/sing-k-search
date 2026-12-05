// The one object every tab, sheet and component shares: the song list, what is remembered on this phone,
// and the few actions that cross from one part of the screen to another (open a song, open an artist, ...).
// app.ts creates it and fills in the actions; nobody else imports another tab or sheet.

import type { Aliases } from '../core/aliases';
import { loadPrefs, savePrefs, type Prefs } from '../core/prefs';
import { createIdResolver, moveToCurrentIds } from '../core/song-ids';
import type { Song, SongList } from '../core/songs';

export type Route = 'search' | 'artists' | 'top' | 'saved';
export const ROUTES: readonly Route[] = ['search', 'artists', 'top', 'saved'];

export interface App {
  root: HTMLElement;
  list: SongList;
  /** Other names of artists (B2ST = 비스트), for the artist search. */
  aliases: Aliases | undefined;
  songs: Song[];
  byId: Map<string, Song>;
  prefs: Prefs;
  /** Settings of this visit that every tab follows but that are not remembered: the funnel (only songs with a number). */
  /** Save `prefs` to this phone. */
  persist(): void;
  /** The page refers to a song by its place in the list; ids hold characters HTML cannot keep. */
  placeOf(song: Song): string | undefined;
  fromPlace(value: string | undefined): Song | undefined;
  /** Saved songs that are in the song list, in saved order. */
  savedSongs(): Song[];
  route(): Route;
  /** How many rows a page of the main list shows (follows the window height). */
  rowsPerPage(): number;

  // Filled in by app.ts.
  render(): void;
  refit(): void;
  toast(text: string): void;
  toggleStar(song: Song): void;
  openSong(song: Song): void;
  /** Open the artist modal where you are (by artist id). */
  openArtist(id: string): void;
  /** Go to the Artists tab and open that artist's modal (from "Same artist"). */
  showArtist(id: string): void;
}

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const notReady = () => {
  throw new Error('app.ts has not set this action yet');
};

export function createApp(root: HTMLElement, list: SongList, rowsPerPage: () => number, aliases?: Aliases): App {
  const songs = list.songs;
  const byId = new Map(songs.map((song) => [song.id, song]));
  const place = new Map(songs.map((song, i) => [song, String(i)]));
  const prefs = loadPrefs(storage());
  const moved = moveToCurrentIds(prefs, createIdResolver(songs, aliases));
  if (moved.changed) {
    prefs.saved = moved.saved;
    prefs.opens = moved.opens;
    prefs.viewed = moved.viewed;
    savePrefs(storage(), prefs);
  }
  return {
    root,
    list,
    aliases,
    songs,
    byId,
    prefs,
    persist: () => savePrefs(storage(), prefs),
    placeOf: (song) => place.get(song),
    fromPlace: (value) => songs[Number(value ?? -1)],
    savedSongs: () => prefs.saved.map((id) => byId.get(id)).filter((song): song is Song => Boolean(song)),
    route: () => ROUTES.find((name) => location.hash === `#/${name}`) ?? 'search',
    rowsPerPage,
    render: notReady,
    refit: notReady,
    toast: notReady,
    toggleStar: notReady,
    openSong: notReady,
    openArtist: notReady,
    showArtist: notReady,
  };
}
