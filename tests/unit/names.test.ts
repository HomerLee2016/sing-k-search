import { describe, expect, it } from 'vitest';
import { surnameDerived } from '../../src/core/names';

describe('surnameDerived', () => {
  it('gives the romaji and the other spelling of Takanashi', () => {
    expect(surnameDerived('高梨')).toEqual([
      { text: 'takanashi', initials: 't', latin: true },
      { text: '小鳥遊', initials: '' },
    ]);
    expect(surnameDerived('小鳥遊')).toEqual([
      { text: 'takanashi', initials: 't', latin: true },
      { text: '高梨', initials: '' },
    ]);
  });

  it('keeps the rest of the name, with kana as romaji', () => {
    expect(surnameDerived('五木ひろし')).toEqual([{ text: 'itsukihiroshi', initials: 'ihrs', latin: true }]);
    expect(surnameDerived('高梨 康治')).toContainEqual({ text: 'takanashi 康治', initials: 't', latin: true });
    expect(surnameDerived(' 高梨')[0].text).toBe('takanashi');
  });

  it('takes the longest listed surname', () => {
    expect(surnameDerived('長谷川')[0].text).toBe('hasegawa');
    expect(surnameDerived('松任谷由実')[0].text).toBe('matsutoya由実');
  });

  it('gives nothing for other text', () => {
    expect(surnameDerived('아이유')).toEqual([]);
    expect(surnameDerived('Eason Chan')).toEqual([]);
    expect(surnameDerived('')).toEqual([]);
  });
});
