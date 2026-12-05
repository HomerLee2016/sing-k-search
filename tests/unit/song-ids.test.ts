import { describe, expect, it } from 'vitest';
import { parseAliases } from '../../src/core/aliases';
import { createIdResolver, moveToCurrentIds } from '../../src/core/song-ids';
import { legacySongId } from '../../src/core/songs';
import { loadNamed } from './named';

const songs = loadNamed(`title,artist,tj,ky,aliases
Midnight blue,ELO,7158,,
Warning,Green Day,7597,,
Gee,소녀시대,,4321,
Same name,Artist One,100,,
Same name,Artist Two,200,,
The Girl Is Mine,Michael Jackson,7706,,Feat.Paul McCartney
쥬얼리 노래,쥬얼리,300,,
Only title,Someone,400,,
Spring,B2ST,500,,
`).songs;
const aliases = parseAliases('names,related\nB2ST;BEAST;비스트,\n').aliases;
const resolve = createIdResolver(songs, aliases);

describe('createIdResolver', () => {
  it('keeps an id that is current, and reads the id of either machine', () => {
    expect(resolve('TJ007158')).toBe('TJ007158');
    expect(resolve('KY004321')).toBe('KY004321');
  });

  it('finds a song by its KY id after a TJ number was added to it', () => {
    const later = createIdResolver(loadNamed('title,artist,tj,ky,aliases\nGee,소녀시대,9999,4321,').songs);
    expect(later('KY004321')).toBe('TJ009999');
  });

  it('knows no song for a number that is not in the list, or text that is not an id', () => {
    expect(resolve('TJ999999')).toBeUndefined();
    expect(resolve('hello')).toBeUndefined();
    expect(resolve('')).toBeUndefined();
  });

  it('reads an old title + artist id, exactly as it was', () => {
    expect(resolve(legacySongId('Midnight blue', 'ELO'))).toBe('TJ007158');
  });

  it('reads an old id whose artist was tidied: case, punctuation, a Feat. part, one name inside another', () => {
    expect(resolve(legacySongId('Midnight blue', 'E.L.O'))).toBe('TJ007158');
    expect(resolve(legacySongId('Warning', 'Green day'))).toBe('TJ007597');
    expect(resolve(legacySongId('The Girl Is Mine', 'Michael Jackson(Feat.Paul McCartney)'))).toBe('TJ007706');
    expect(resolve(legacySongId('쥬얼리 노래', '쥬얼리(Jewelry)'))).toBe('TJ000300');
  });

  it('reads an old id whose artist is an alias of the current one', () => {
    expect(resolve(legacySongId('Spring', 'BEAST'))).toBe('TJ000500');
  });

  it('picks the right song when two share a title, by artist', () => {
    expect(resolve(legacySongId('Same name', 'artist two'))).toBe('TJ000200');
  });

  it('refuses to guess between two songs with the same title and an unknown artist', () => {
    expect(resolve(legacySongId('Same name', 'Artist Three'))).toBeUndefined();
  });

  it('takes the only song with that title even if the artist cannot be recognised, but not a wrong title', () => {
    expect(resolve(legacySongId('Only title', 'Totally different'))).toBe('TJ000400');
    expect(resolve(legacySongId('No such title', 'Someone'))).toBeUndefined();
  });

  it('works without aliases and with an empty song list', () => {
    expect(createIdResolver(songs)(legacySongId('Spring', 'BEAST'))).toBe('TJ000500');
    expect(createIdResolver([])(legacySongId('Spring', 'BEAST'))).toBeUndefined();
  });
});

describe('moveToCurrentIds', () => {
  it('gives saved songs and open counts their new ids, keeping the order', () => {
    const moved = moveToCurrentIds(
      { saved: [legacySongId('Warning', 'Green day'), 'KY004321', legacySongId('Midnight blue', 'E.L.O')], opens: { [legacySongId('Warning', 'Green day')]: 2 }, viewed: [] },
      resolve,
    );
    expect(moved).toEqual({ saved: ['TJ007597', 'KY004321', 'TJ007158'], opens: { TJ007597: 2 }, viewed: [], changed: true });
  });

  it('makes two ids of one song a single saved song and adds their open counts', () => {
    const moved = moveToCurrentIds(
      { saved: ['TJ007158', legacySongId('Midnight blue', 'E.L.O')], opens: { TJ007158: 1, [legacySongId('Midnight blue', 'ELO')]: 2 }, viewed: [] },
      resolve,
    );
    expect(moved).toEqual({ saved: ['TJ007158'], opens: { TJ007158: 3 }, viewed: [], changed: true });
  });

  it('keeps an id that matches no song, so it can match after a later song list update', () => {
    const moved = moveToCurrentIds({ saved: ['gone\u0000nobody', 'TJ007158'], opens: { 'gone\u0000nobody': 4 }, viewed: [] }, resolve);
    expect(moved).toEqual({ saved: ['gone\u0000nobody', 'TJ007158'], opens: { 'gone\u0000nobody': 4 }, viewed: [], changed: false });
  });

  it('reports no change for ids that are already current, and for nothing at all', () => {
    expect(moveToCurrentIds({ saved: ['TJ007158'], opens: { TJ007158: 1 }, viewed: [] }, resolve).changed).toBe(false);
    expect(moveToCurrentIds({ saved: [], opens: {}, viewed: [] }, resolve)).toEqual({ saved: [], opens: {}, viewed: [], changed: false });
  });
});

describe('moving the Recent list', () => {
  it('gives opened songs their current ids, without repeats and in order', () => {
    const old = legacySongId('Warning', 'Green day');
    const moved = moveToCurrentIds({ saved: [], opens: {}, viewed: [old, 'KY004321', 'TJ007597', 'gone\u0000nobody'] }, resolve);
    expect(moved.viewed).toEqual(['TJ007597', 'KY004321', 'gone\u0000nobody']);
    expect(moved.changed).toBe(true);
  });
});

describe('songs with the same title and artist', () => {
  const twins = loadNamed('title,artist,tj,ky,aliases\nSame song,Same Artist,100,,\nSame song,Same Artist,200,50,\nSame song,Same Artist,,300,\n').songs;
  const again = createIdResolver(twins);

  it('keeps each row with its own id', () => {
    expect(twins.map((song) => song.id)).toEqual(['TJ000100', 'TJ000200', 'KY000300']);
    expect(again('TJ000200')).toBe('TJ000200');
    expect(again('KY000050')).toBe('TJ000200');
  });

  it('gives an old title + artist save to the first row, always the same one', () => {
    expect(again(legacySongId('Same song', 'Same Artist'))).toBe('TJ000100');
  });

  it('saves and counts each twin on its own', () => {
    const moved = moveToCurrentIds({ saved: ['TJ000100', 'KY000300'], opens: { TJ000200: 2 }, viewed: [] }, again);
    expect(moved).toEqual({ saved: ['TJ000100', 'KY000300'], opens: { TJ000200: 2 }, viewed: [], changed: false });
  });
});

describe('old saves after the KY numbers were added as twin rows (5 Dec bug: saved songs vanished)', () => {
  // A TJ row and a KY-only row of one song, the artist spelled differently from the old save.
  const rows = loadNamed('title,artist,tj,ky,aliases\nLovefool,The Cardigans,7757,,\nLOVEFOOL,The Cardigans,,8295,\nOther,Someone,1,,\nOther,Another,2,,\n').songs;
  const read = createIdResolver(rows);

  it('gives an old title + artist save to the first twin instead of dropping it', () => {
    expect(read(legacySongId('Lovefool', 'Cardigans'))).toBe('TJ007757');
  });

  it('still matches nothing when several different songs share the title and the artist is unknown', () => {
    expect(read(legacySongId('Other', 'Nobody'))).toBeUndefined();
  });
});
