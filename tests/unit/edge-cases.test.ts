// Edge cases across the core modules: odd input the app can meet in real use (blank values, odd spacing,
// width variants, broken storage, huge or empty lists). Kept in one file so a reader sees the limits at a glance.
import { describe, expect, it } from 'vitest';
import { artistGroups, bySongNumber, filterArtists, recentSongs, withNumber } from '../../src/core/browse';
import { assignCountries, choiceOf, onlyCountry, parseArtists } from '../../src/core/countries';
import { parseCsv, parseCsvLine } from '../../src/core/csv';
import { fitPageSize, pageContaining, paginate, sortItems, syncPaging, turn, START } from '../../src/core/paging';
import { addOpen, addRecent, loadPrefs, MAX_RECENT, toggleSaved } from '../../src/core/prefs';
import { loadSongs, parseSongs, songId } from '../../src/core/songs';
import { parseNumberList } from '../../src/core/transfer';

const memory = (value: string | null) => ({ getItem: () => value, setItem: () => undefined });
const { songs } = parseSongs(`title,artist,tj,ky,aliases,country
Spring day,BTS,10,,,
Butter,bts,9,20,,
Flower,아이유 (IU),3,4,꽃,
Sakura,森山直太朗,,7,,JP
Lonely,Unknown,5,,,`);

describe('csv edge cases', () => {
  it('keeps empty fields at the start, middle and end', () => {
    expect(parseCsvLine(',a,,b,', 1)).toEqual(['', 'a', '', 'b', '']);
  });
  it('trims spaces around every field, quoted or not (a title never starts with a space)', () => {
    expect(parseCsvLine('  "  a  " , b ', 1)).toEqual(['a', 'b']);
  });
  it('reads a file that is only comments or only blank lines', () => {
    expect(parseCsv('# a\n#b\n\n').rows).toEqual([]);
    expect(parseCsv('').rows).toEqual([]);
  });
});

describe('songs edge cases', () => {
  it('reads a header in another case and a file with only the header', () => {
    expect(parseSongs('TITLE,Artist,TJ,KY,Aliases').songs).toEqual([]);
    expect(parseSongs('TITLE,Artist,TJ,KY,Aliases').errors).toEqual([]);
  });
  it('gives the same id for full-width and normal letters', () => {
    expect(songId('ＢＴＳ', 'Ｉ Ｕ')).toBe(songId('bts', 'i u'));
  });
  it('drops empty aliases between semicolons', () => {
    expect(parseSongs('title,artist,tj,ky,aliases\nA,B,1,,x;;  ;y').songs[0].aliases).toEqual(['x', 'y']);
    expect(loadSongs('title,artist,tj,ky,aliases\nA,B,1,,x;;  ;y').songs[0].aliases).toEqual(['x', 'y']);
  });
  it('an empty file gives no songs and says what is missing', () => {
    expect(parseSongs('').songs).toEqual([]);
    expect(parseSongs('').errors[0]).toMatch(/header/);
    expect(loadSongs('').songs).toEqual([]);
  });
});

describe('countries edge cases', () => {
  it('a lower-case or long code is not a country', () => {
    const { countries, errors } = parseArtists('artist,country\nA,kr\nB,KOR\nC,KR');
    expect([...countries.values()]).toEqual(['KR']);
    expect(errors).toHaveLength(2);
  });
  it('finds the artist whatever the case or width', () => {
    const list = parseSongs('title,artist,tj,ky,aliases\nA,ｂｔｓ,1,,').songs;
    assignCountries(list, parseArtists('artist,country\nBTS,KR').countries);
    expect(list[0].country).toBe('KR');
  });
  it('keeps an unknown country out of every named choice and out of Other', () => {
    const unknown = songs.filter((song) => song.country === '');
    expect(choiceOf('')).toBe('');
    for (const choice of ['KR', 'JP', 'CN', 'HK', 'TW', 'other'] as const) {
      expect(onlyCountry(unknown, choice)).toEqual([]);
    }
    expect(onlyCountry(unknown, 'all')).toBe(unknown);
  });
});

describe('browse edge cases', () => {
  it('groups artists that differ only in case, and keeps the first spelling', () => {
    expect(artistGroups(songs).find((group) => group.count === 2)).toEqual({ artist: 'BTS', count: 2 });
  });
  it('an artist query of only spaces or punctuation keeps everyone', () => {
    const groups = artistGroups(songs);
    expect(filterArtists(groups, '   ')).toBe(groups);
    expect(filterArtists(groups, ' - ')).toBe(groups);
  });
  it('Recent ignores opens of songs that are no longer in the list', () => {
    expect(recentSongs(songs, { gone: 99, [songs[0].id]: 1 }, ['gone', songs[0].id]).map((song) => song.title)).toEqual(['Spring day']);
  });
  it('sorting by number puts songs without a number last on either machine', () => {
    expect([...songs].sort(bySongNumber('ky')).map((song) => song.ky)).toEqual(['4', '7', '20', '', '']);
    expect(withNumber(songs, 'ky').every((song) => song.ky !== '')).toBe(true);
  });
});

describe('paging edge cases', () => {
  it('a list that shrinks to nothing gives an empty first page', () => {
    expect(paginate([], 5, 10)).toMatchObject({ page: 1, items: [] });
  });
  it('turning before the first page and past the last is clamped by paginate', () => {
    const items = [1, 2, 3];
    expect(paginate(items, turn(START, -3).page, 2).page).toBe(1);
    expect(paginate(items, turn({ key: 'k', page: 2 }, 5).page, 2).page).toBe(2);
  });
  it('the same key keeps the state object itself', () => {
    const state = { key: 'a', page: 3 };
    expect(syncPaging(state, 'a')).toBe(state);
  });
  it('sorting keeps the order of ties', () => {
    const items = [{ n: 1, id: 'a' }, { n: 0, id: 'b' }, { n: 1, id: 'c' }];
    const sorted = sortItems(items, [{ id: 'n', label: 'N', compare: (a, b) => a.n - b.n }], 'n').items;
    expect(sorted.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
  it('a negative or infinite space gives the smallest or the default page', () => {
    expect(fitPageSize(-100, 50)).toBe(5);
    expect(fitPageSize(Infinity, 50)).toBe(10);
    expect(pageContaining(Infinity, 10)).toBe(Infinity);
  });
});

describe('prefs edge cases', () => {
  it('JSON that is not an object falls back to the defaults', () => {
    for (const text of ['null', '[]', '42', '"text"']) {
      const prefs = loadPrefs(memory(text));
      expect(prefs.machine).toBe('tj');
      expect(prefs.saved).toEqual([]);
    }
  });
  it('drops open counts that are not whole positive numbers', () => {
    expect(loadPrefs(memory(JSON.stringify({ opens: { a: 2, b: 0, c: -1, d: 1.5, e: '3', f: null } }))).opens).toEqual({ a: 2 });
    expect(loadPrefs(memory(JSON.stringify({ opens: [1, 2] }))).opens).toEqual({});
  });
  it('saving the same song twice removes it; recent keeps the newest spelling', () => {
    expect(toggleSaved(toggleSaved([], 'a'), 'a')).toEqual([]);
    expect(addRecent(['Flower'], '  FLOWER ')).toEqual(['FLOWER']);
  });
  it('the recent list never grows past its limit', () => {
    let recent: string[] = [];
    for (let i = 0; i < MAX_RECENT * 3; i += 1) recent = addRecent(recent, `q${i}`);
    expect(recent).toHaveLength(MAX_RECENT);
    expect(recent[0]).toBe(`q${MAX_RECENT * 3 - 1}`);
  });
  it('counting opens never changes the map it was given', () => {
    const opens = Object.freeze({ a: 1 });
    expect(addOpen(opens, 'a')).toEqual({ a: 2 });
  });
});

describe('transfer edge cases', () => {
  it('reads numbers with tabs, full-width spaces and Windows line endings', () => {
    const parsed = parseNumberList('1\t2\r\n3　4');
    expect(parsed).toMatchObject({ ok: true });
    if (parsed.ok) expect(parsed.numbers).toEqual(['1', '2', '3', '4']);
  });
});
