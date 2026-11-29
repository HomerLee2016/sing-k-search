import { describe, expect, it } from 'vitest';
import { foldSound } from '../../src/core/sound';
import { addWord, createVocabulary, oneSlipApart, suggestWords } from '../../src/core/typo';

describe('oneSlipApart', () => {
  it('sees a changed, added, dropped or swapped letter', () => {
    expect(oneSlipApart('sarang', 'sarong')).toBe(true);
    expect(oneSlipApart('sarang', 'saranng')).toBe(true);
    expect(oneSlipApart('sarang', 'sarag')).toBe(true);
    expect(oneSlipApart('sarang', 'sarnag')).toBe(true);
    expect(oneSlipApart('sarang', 'arang')).toBe(true);
    expect(oneSlipApart('saran', 'sarang')).toBe(true);
  });

  it('does not accept equal words, two slips or very different lengths', () => {
    expect(oneSlipApart('sarang', 'sarang')).toBe(false);
    expect(oneSlipApart('sarang', 'sorong')).toBe(false);
    expect(oneSlipApart('sarang', 'sarnga')).toBe(false);
    expect(oneSlipApart('sarang', 'sara')).toBe(false);
    expect(oneSlipApart('abcd', 'xabcdx')).toBe(false);
    expect(oneSlipApart('abcd', 'abxxd')).toBe(false);
  });
});

describe('suggestWords', () => {
  const vocabulary = createVocabulary();
  for (const word of ['butterfly', 'butterfly', 'butterfli', '사랑해요', '사랑해요', '사랑했어', 'abc', '봄날', '2ne1', '']) addWord(vocabulary, word);

  it('suggests Latin words, most common first', () => {
    const found = suggestWords(vocabulary, 'butterfy', foldSound('butterfy'));
    expect(found).toEqual([foldSound('butterfly')]);
  });

  it('suggests the romanization of Hangul words for a Latin typo', () => {
    expect(suggestWords(vocabulary, 'sarangheyo', foldSound('sarangheyo'))).toContain(foldSound('saranghaeyo'));
  });

  it('suggests Hangul words for a Hangul typo', () => {
    expect(suggestWords(vocabulary, '사랑해오', null)).toEqual(['사랑해요']);
  });

  it('does not correct words that are too short', () => {
    expect(suggestWords(vocabulary, 'abd', 'abt')).toEqual([]);
    expect(suggestWords(vocabulary, '봄날', null)).toEqual([]);
  });
});
