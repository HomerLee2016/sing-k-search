import { describe, expect, it } from 'vitest';
import type { Song } from '../../src/core/songs';
import { loadNamed } from './named';
import {
  buildExport,
  exportFileName,
  importNumbers,
  MAX_IMPORT_CHARS,
  MAX_IMPORT_ENTRIES,
  parseExportFile,
  parseNumberList,
} from '../../src/core/transfer';

const songs: Song[] = loadNamed(`title,artist,tj,ky,aliases
Flower,Jisoo,111,,
Rapids,Yuna,222,2220,
Gicha,IU,,3330,
Dawn,IU,444,4440,
`).songs;
const [flower, rapids, gicha, dawn] = songs as [Song, Song, Song, Song];

describe('buildExport', () => {
  it('lists number, title and artist in saved order, with a version and the machine', () => {
    const out = buildExport([dawn, flower, rapids], 'tj');
    expect(out.file).toEqual({
      app: 'sing-k',
      version: 1,
      machine: 'tj',
      songs: [
        { number: '444', title: 'Dawn', artist: 'IU' },
        { number: '111', title: 'Flower', artist: 'Jisoo' },
        { number: '222', title: 'Rapids', artist: 'Yuna' },
      ],
    });
    expect(out.numbers).toEqual(['444', '111', '222']);
    expect(out.omitted).toBe(0);
    expect(JSON.parse(out.json)).toEqual(out.file);
  });

  it('leaves out songs with no number on that machine and says how many', () => {
    const out = buildExport([flower, rapids, gicha], 'ky');
    expect(out.numbers).toEqual(['2220', '3330']);
    expect(out.omitted).toBe(1);
  });

  it('exports nothing for nothing', () => {
    expect(buildExport([], 'tj')).toMatchObject({ numbers: [], omitted: 0 });
  });

  it('names the file after the machine', () => {
    expect(exportFileName('ky')).toBe('sing-k-saved-ky.json');
  });
});

describe('parseNumberList', () => {
  it('reads numbers split by spaces, new lines, commas and semicolons', () => {
    expect(parseNumberList('111, 222\n333;444  555，666、777\r\n')).toEqual({ ok: true, numbers: ['111', '222', '333', '444', '555', '666', '777'], invalid: 0 });
  });

  it('counts what is not a number instead of using it', () => {
    expect(parseNumberList('111 abc 12345678 <b>1</b> -5')).toEqual({ ok: true, numbers: ['111'], invalid: 4 });
  });

  it('accepts an empty paste', () => {
    expect(parseNumberList('  \n ')).toEqual({ ok: true, numbers: [], invalid: 0 });
  });

  it('refuses text that is too big or has too many numbers', () => {
    expect(parseNumberList('1'.repeat(MAX_IMPORT_CHARS + 1))).toMatchObject({ ok: false });
    expect(parseNumberList(Array(MAX_IMPORT_ENTRIES + 1).fill('1').join(' '))).toEqual({ ok: false, error: 'Too many numbers.' });
    expect(parseNumberList(Array(MAX_IMPORT_ENTRIES).fill('1').join(' '))).toMatchObject({ ok: true });
  });
});

describe('parseExportFile', () => {
  const file = (changes: object) => JSON.stringify({ app: 'sing-k', version: 1, machine: 'tj', songs: [], ...changes });

  it('reads the file the export makes', () => {
    const { json } = buildExport([flower, dawn], 'tj');
    expect(parseExportFile(json)).toEqual({ ok: true, machine: 'tj', numbers: ['111', '444'], invalid: 0 });
  });

  it('takes numbers as text or whole numbers, and ignores title and artist', () => {
    const songsList = [{ number: 5, title: '<img src=x onerror=alert(1)>' }, { number: '6' }];
    expect(parseExportFile(file({ machine: 'ky', songs: songsList }))).toEqual({ ok: true, machine: 'ky', numbers: ['5', '6'], invalid: 0 });
  });

  it('counts entries without a usable number', () => {
    const bad = [null, 7, 'x', {}, { number: 1.5 }, { number: -1 }, { number: '1e3' }, { number: 'a' }, { number: Number.MAX_SAFE_INTEGER + 2 }, { number: [] }, { number: '99' }];
    expect(parseExportFile(file({ songs: bad }))).toEqual({ ok: true, machine: 'tj', numbers: ['99'], invalid: 10 });
  });

  it('rejects text that is not JSON', () => {
    expect(parseExportFile('111 222')).toEqual({ ok: false, error: 'That is not a Sing-K file.' });
  });

  it('rejects JSON that is not a Sing-K export', () => {
    for (const text of ['null', '[]', '5', '"x"', file({ app: 'other' }), file({ version: 'one' }), file({ version: 0 }), file({ songs: {} })]) {
      expect(parseExportFile(text)).toEqual({ ok: false, error: 'That is not a Sing-K file.' });
    }
  });

  it('rejects a file from a newer version, or without a machine', () => {
    expect(parseExportFile(file({ version: 2 }))).toEqual({ ok: false, error: 'That file is from a newer version of Sing-K.' });
    expect(parseExportFile(file({ machine: 'xx' }))).toEqual({ ok: false, error: 'The file does not say TJ or KY.' });
  });

  it('rejects files that are too big or hold too many songs', () => {
    expect(parseExportFile(' '.repeat(MAX_IMPORT_CHARS + 1))).toEqual({ ok: false, error: 'That is too big to read.' });
    expect(parseExportFile(file({ songs: Array(MAX_IMPORT_ENTRIES + 1).fill({ number: '1' }) }))).toEqual({ ok: false, error: 'Too many songs.' });
  });
});

describe('export files and ids', () => {
  it('has numbers, not ids, in the file, so a file from before ids were numbers still imports', () => {
    expect(buildExport([flower], 'tj').json).not.toContain('TJ0');
    const old = JSON.stringify({ app: 'sing-k', version: 1, machine: 'tj', songs: [{ number: '111', title: 'Flower', artist: 'Old artist name' }] });
    const parsed = parseExportFile(old);
    expect(parsed).toEqual({ ok: true, machine: 'tj', numbers: ['111'], invalid: 0 });
    expect(importNumbers(songs, [], 'tj', (parsed as { numbers: string[] }).numbers).saved).toEqual([flower.id]);
  });

  it('round-trips: what is exported imports back to the same saved songs', () => {
    const out = buildExport([dawn, rapids], 'ky');
    const back = parseExportFile(out.json);
    expect(importNumbers(songs, [], 'ky', (back as { numbers: string[] }).numbers).saved).toEqual([dawn.id, rapids.id]);
  });
});

describe('importNumbers', () => {
  it('adds matching songs first, in the order given, and keeps what was saved', () => {
    const out = importNumbers(songs, [dawn.id], 'tj', ['222', '111']);
    expect(out).toEqual({ saved: [rapids.id, flower.id, dawn.id], added: 2, already: 0, unknown: [] });
  });

  it('matches on the machine asked for', () => {
    expect(importNumbers(songs, [], 'ky', ['3330', '111']).saved).toEqual([gicha.id]);
  });

  it('counts songs already saved, a number listed twice, and unknown numbers once each', () => {
    const out = importNumbers(songs, [flower.id], 'tj', ['111', '222', '222', '999', '999', '888']);
    expect(out).toEqual({ saved: [rapids.id, flower.id], added: 1, already: 2, unknown: ['999', '888'] });
  });

  it('never drops saved songs the list no longer has', () => {
    expect(importNumbers(songs, ['gone'], 'tj', ['111']).saved).toEqual([flower.id, 'gone']);
  });

  it('does nothing for no numbers', () => {
    expect(importNumbers(songs, [flower.id], 'tj', [])).toEqual({ saved: [flower.id], added: 0, already: 0, unknown: [] });
  });
});
