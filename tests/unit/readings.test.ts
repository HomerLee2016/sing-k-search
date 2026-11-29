import { describe, expect, it } from 'vitest';
import { parseReadingsTable, pickReadings } from '../../src/core/readings';

const table = parseReadingsTable('陳\tchen\tcan\t진\t陈\t\n愛\tai\toi\t애\t爱\t\n\n乂\tyi\n');

describe('parseReadingsTable', () => {
  it('reads one character per line and fills in what is missing', () => {
    expect(table['陳']).toEqual(['chen', 'can', '진', '陈', '']);
    expect(table['乂']).toEqual(['yi', '', '', '', '']);
    expect(Object.keys(table)).toHaveLength(3);
  });
});

describe('pickReadings', () => {
  it('keeps only the characters the text uses', () => {
    expect(Object.keys(pickReadings(table, 'title,陳,Take the train,陳陳'))).toEqual(['陳']);
  });

  it('skips characters the table does not know, and gives nothing for text without Chinese characters', () => {
    expect(pickReadings(table, '鬱 愛')).toEqual({ 愛: table['愛'] });
    expect(pickReadings(table, 'Eason Chan 아이유')).toEqual({});
  });
});
