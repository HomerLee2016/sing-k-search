import { describe, expect, it } from 'vitest';
import { deriveHan, hasHan, type Readings } from '../../src/core/han';

const readings: Readings = {
  陳: ['chen', 'can', '진', '陈', ''],
  奕: ['yi', 'jik', '혁', '', ''],
  迅: ['xun', 'seon', '신', '', ''],
  愛: ['ai', 'oi', '애', '爱', ''],
  爱: ['ai', 'oi', '', '', '愛'],
  鐘: ['', 'zung', '종', '钟', ''],
  城: ['cheng', 'sing', '', '', ''],
  乂: ['yi', '', '', '', ''],
};

describe('hasHan', () => {
  it('spots Chinese characters', () => {
    expect(hasHan('陳奕迅')).toBe(true);
    expect(hasHan('Eason Chan')).toBe(false);
    expect(hasHan('이소라')).toBe(false);
  });
});

describe('deriveHan', () => {
  const texts = (raw: string) => deriveHan(raw, readings).map((found) => found.text);

  it('gives nothing for text without Chinese characters', () => {
    expect(deriveHan('Eason Chan', readings)).toEqual([]);
  });

  it('gives Mandarin, Cantonese, Yale-like, Korean reading and Simplified for 陳奕迅', () => {
    expect(deriveHan('陳奕迅', readings)).toEqual([
      { text: 'chenyixun', initials: 'cyx', latin: true },
      { text: 'canjikseon', initials: 'cjs', latin: true },
      { text: 'chanyikseon', initials: 'cys', latin: true },
      { text: '진혁신', initials: undefined },
      { text: '陈奕迅', initials: '' },
    ]);
  });

  it('gives the Traditional form of a Simplified title', () => {
    expect(texts('爱')).toEqual(['ai', 'oi', 'oi', '愛']);
  });

  it('turns Cantonese j, z and c into their Yale-like letters', () => {
    expect(texts('鐘')).toContain('jung'); // z -> j
    expect(deriveHan('奕', readings)).toContainEqual({ text: 'yik', initials: 'y', latin: true }); // j -> y
  });

  it('skips letters it does not know and keeps unknown characters in the other forms', () => {
    expect(texts('陳 丿')).toEqual(['chen', 'can', 'chan', '진', '陈 丿']);
  });

  it('skips a missing reading of one kind without losing the others', () => {
    expect(texts('鐘')).toEqual(['zung', 'jung', '종', '钟']);
    expect(texts('城')).toEqual(['cheng', 'sing', 'sing']);
  });

  it('gives only the readings a character has', () => {
    expect(texts('乂')).toEqual(['yi']);
  });

  it('gives nothing for characters the table does not know', () => {
    expect(texts('丿')).toEqual([]);
  });
});
