import { describe, expect, it } from 'vitest';
import { hasKana, kanaRomaji, toHiragana, toKatakana } from '../../src/core/kana';

describe('kana conversion', () => {
  it('moves between hiragana and katakana and leaves other text alone', () => {
    expect(toHiragana('サクラ ヴ abc 桜')).toBe('さくら ゔ abc 桜');
    expect(toKatakana('さくら ゔ abc 桜')).toBe('サクラ ヴ abc 桜');
  });

  it('knows when text holds kana', () => {
    expect(hasKana('さくら')).toBe(true);
    expect(hasKana('サクラ')).toBe(true);
    expect(hasKana('ー')).toBe(true);
    expect(hasKana('桜 sakura 사랑')).toBe(false);
  });
});

describe('kanaRomaji', () => {
  const hepburn = (text: string) => kanaRomaji(text).hepburn;
  const kunrei = (text: string) => kanaRomaji(text).kunrei;

  it.each([
    ['さくら', 'sakura'],
    ['サクラ', 'sakura'],
    ['しんぶん', 'shinbun'],
    ['つき', 'tsuki'],
    ['ちから', 'chikara'],
    ['ふじ', 'fuji'],
    ['わたし', 'watashi'],
    ['をとめ', 'otome'],
    ['がっこう', 'gakkou'],
    ['きって', 'kitte'],
    ['まっちゃ', 'matcha'],
    ['きょう', 'kyou'],
    ['しゃしん', 'shashin'],
    ['ちゅうい', 'chuui'],
    ['じゃんぷ', 'janpu'],
    ['ひゃく', 'hyaku'],
    ['ファイト', 'faito'],
    ['ティー', 'tii'],
    ['ウィンク', 'winku'],
    ['シェフ', 'shefu'],
    ['ヴァイオリン', 'vaiorin'],
    ['コーヒー', 'koohii'],
    ['ラーメン', 'raamen'],
    ['ぱぴぷぺぽ', 'papipupepo'],
    ['ずづぢ', 'zuzuji'],
  ])('%s -> %s (Hepburn)', (text, expected) => {
    expect(hepburn(text)).toBe(expected);
  });

  it.each([
    ['しんぶん', 'sinbun'],
    ['つき', 'tuki'],
    ['ちから', 'tikara'],
    ['ふじ', 'huzi'],
    ['しゃしん', 'syasin'],
    ['ちゅうい', 'tyuui'],
    ['じゃんぷ', 'zyanpu'],
    ['ぢゃ', 'dya'],
    ['きって', 'kitte'],
    ['まっちゃ', 'mattya'],
    ['ふぁ', 'fa'],
  ])('%s -> %s (Kunrei)', (text, expected) => {
    expect(kunrei(text)).toBe(expected);
  });

  it('takes the first letter of every sound', () => {
    expect(kanaRomaji('さくら').initials).toBe('skr');
    expect(kanaRomaji('しゃしん').initials).toBe('ssn');
    expect(kanaRomaji('きって').initials).toBe('kt');
  });

  it('keeps other characters, a lone long mark and a lone small tsu', () => {
    expect(kanaRomaji('桜 Love さくら!').hepburn).toBe('桜 Love sakura!');
    expect(kanaRomaji('ー').hepburn).toBe('');
    expect(kanaRomaji('っ').hepburn).toBe('');
    expect(kanaRomaji('っa').hepburn).toBe('a');
    expect(kanaRomaji('ゃ').hepburn).toBe('ゃ');
    expect(kanaRomaji('')).toEqual({ hepburn: '', kunrei: '', initials: '' });
  });
});
