import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expandQuery, loadAliases, parseAliases } from '../../src/core/aliases';
import { parseArtists } from '../../src/core/artists';
import { parseSongs } from '../../src/core/songs';
import { normalize } from '../../src/core/songlist';

const HEADER = 'names,related';
const FILE = `# comment\n${HEADER}\n비스트;B2ST;BEAST,윤두준;양요섭\n에일리;Ailee\n소녀시대;Girls' Generation`;

describe('parseAliases', () => {
  it('reads names and related, ignoring case, spaces and punctuation', () => {
    const { aliases, errors } = parseAliases(FILE);
    expect(errors).toEqual([]);
    expect(aliases.get(normalize('B2ST'))?.[0].names).toEqual(['비스트', 'B2ST', 'BEAST']);
    expect(aliases.get('beast')?.[0].related).toEqual(['윤두준', '양요섭']);
    expect(aliases.get('girlsgeneration')?.[0].names).toEqual(['소녀시대', "Girls' Generation"]);
    expect(aliases.get('윤두준')).toBeUndefined();
  });

  it('accepts a header without the related column', () => {
    expect(parseAliases('names\nA;B').errors).toEqual([]);
  });

  it('keeps one spelling when a line repeats a name', () => {
    expect(parseAliases(`${HEADER}\nBEAST;beast;비스트`).aliases.get('beast')?.[0].names).toEqual(['beast', '비스트']);
  });

  it('wants the header first', () => {
    expect(parseAliases('A;B').errors[0]).toContain('The first row must be the header');
    expect(parseAliases('').errors[0]).toContain('The first row must be the header');
  });

  it('reports a broken quote with its line', () => {
    expect(parseAliases(`${HEADER}\n"A;B`).errors[0]).toContain('Line 2');
  });

  it('describes each mistake with its line number', () => {
    const { aliases, errors } = parseAliases(`${HEADER}\n,\nSolo\nSolo2,진\n비스트;B2ST\nB2ST;BEAST\nA;B;C,x,y\n!!;??`);
    expect(errors).toEqual([
      'Line 2: names is empty.',
      'Line 3: "Solo" needs a second name or some related artists.',
      'Line 4: related "진" is too short to look for. Use at least 2 letters.',
      'Line 7: has 3 fields, expected at most 2. Split names and related with ; (a semicolon).',
      'Line 8: names is empty.',
    ]);
    expect([...aliases.keys()]).toEqual(['비스트', 'b2st', 'beast']);
  });

  it('lets two artists share a name, and a search finds both', () => {
    const { aliases, errors } = parseAliases(`${HEADER}\nLiSA;리사,라이사\n블랙핑크;BLACKPINK;Lisa,제니`);
    expect(errors).toEqual([]);
    expect(aliases.get('lisa')).toHaveLength(2);
    expect(expandQuery(aliases, 'lisa')).toEqual({ names: ['리사', '블랙핑크', 'BLACKPINK'], related: ['라이사', '제니'] });
  });

  it('allows a single name when it has related artists', () => {
    expect(parseAliases(`${HEADER}\n에일리,에이리`).errors).toEqual([]);
  });
});

describe('loadAliases', () => {
  it('gives the aliases of a good file', () => {
    expect(loadAliases(FILE).size).toBe(7);
  });

  it('gives none for a broken file, so search still works', () => {
    expect(loadAliases('nonsense').size).toBe(0);
  });
});

describe('expandQuery', () => {
  const aliases = parseAliases(FILE).aliases;

  it('does nothing without aliases or when the query is no alias', () => {
    expect(expandQuery(undefined, 'beast')).toBeUndefined();
    expect(expandQuery(new Map(), 'beast')).toBeUndefined();
    expect(expandQuery(aliases, 'bomnal')).toBeUndefined();
    expect(expandQuery(aliases, 'bomnal 봄')).toBeUndefined();
  });

  it('gives the other names and the members for an alias', () => {
    expect(expandQuery(aliases, 'BEAST')).toEqual({ names: ['비스트', 'B2ST'], related: ['윤두준', '양요섭'] });
    expect(expandQuery(aliases, ' b2 st ')).toEqual({ names: ['비스트', 'BEAST'], related: ['윤두준', '양요섭'] });
    expect(expandQuery(aliases, 'girls generation')?.names).toEqual(['소녀시대']);
  });

  it('swaps an alias inside a longer query, without the members', () => {
    expect(expandQuery(aliases, 'b2st you')).toEqual({ names: ['비스트 you', 'BEAST you'], related: [] });
    expect(expandQuery(aliases, 'you 에일리')).toEqual({ names: ['you Ailee'], related: [] });
  });
});

describe('data/aliases.csv', () => {
  // Fails CI when a hand edit breaks the alias list. The message names the line to fix.
  it('has no mistakes', () => {
    const list = parseAliases(readFileSync('data/aliases.csv', 'utf8'));
    expect(list.errors).toEqual([]);
    expect(list.aliases.size).toBeGreaterThan(0);
  });

  it('only lists artists that have songs', () => {
    const songs = parseSongs(readFileSync('data/songs.csv', 'utf8'), parseArtists(readFileSync('data/artists.csv', 'utf8')).artists).songs;
    const artists = songs.map((song) => normalize(song.artist)).join('\n');
    const unused = new Set<string>();
    for (const group of new Set([...parseAliases(readFileSync('data/aliases.csv', 'utf8')).aliases.values()].flat())) {
      if (!group.names.some((name) => artists.includes(normalize(name)))) unused.add(group.names[0]);
    }
    expect([...unused]).toEqual([]);
  });
});
