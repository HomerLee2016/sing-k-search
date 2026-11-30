import { describe, expect, it } from 'vitest';
import { CsvError, parseCsv, parseCsvLine } from '../../src/core/csv';

describe('parseCsvLine', () => {
  it('splits on commas and trims spaces', () => {
    expect(parseCsvLine('a, b ,c', 1)).toEqual(['a', 'b', 'c']);
    expect(parseCsvLine('a,,', 1)).toEqual(['a', '', '']);
  });

  it('reads quoted fields with commas and doubled quotes', () => {
    expect(parseCsvLine('"Hello, World",x', 1)).toEqual(['Hello, World', 'x']);
    expect(parseCsvLine(' "say ""hi""" ,y', 1)).toEqual(['say "hi"', 'y']);
  });

  it('keeps a quote that is inside a plain field', () => {
    expect(parseCsvLine("Girls' Generation,it\"s", 1)).toEqual(["Girls' Generation", 'it"s']);
  });

  it('reports an unclosed quote with its line', () => {
    expect(() => parseCsvLine('"open,x', 7)).toThrow(CsvError);
    expect(() => parseCsvLine('"open,x', 7)).toThrow('Line 7: a quote (") is opened but never closed');
  });
});

describe('parseCsv', () => {
  it('treats #name as data, only "# " or a lone # as a comment', () => {
    const file = parseCsv('#안녕,KR\n# note\n#\n#hash,US\n');
    expect(file.comments).toEqual(['note', '']);
    expect(file.rows.map((r) => r.fields[0])).toEqual(['#안녕', '#hash']);
  });

  it('skips blank lines, collects comments, numbers lines from 1', () => {
    const file = parseCsv('﻿# hello\r\na,b\r\n\r\n  # second\nc,d\n');
    expect(file.comments).toEqual(['hello', 'second']);
    expect(file.rows).toEqual([
      { line: 2, fields: ['a', 'b'] },
      { line: 5, fields: ['c', 'd'] },
    ]);
  });
});
