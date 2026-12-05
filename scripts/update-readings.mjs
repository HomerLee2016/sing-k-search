// Rebuilds data/hanzi-readings.tsv from the Unicode Unihan database. Run it rarely (a new Unicode release,
// or when a song brings a character the table lacks):
//
//   curl -O https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip && unzip Unihan.zip -d unihan
//   node scripts/update-readings.mjs unihan
//
// Output: one line per character, tab separated: character, Mandarin (pinyin, no tone), Cantonese (Jyutping, no tone),
// Korean reading, Simplified form, Traditional form. The first reading of each kind is kept.
// Characters: the common sets (Big5, GB 2312, JIS X 0208/0213, KS X 1001) plus every character in data/songs.csv and data/artists.csv (artist names live there since the artist-id migration).
// Unihan data is under the Unicode License v3 (see data/hanzi-readings.LICENSE.txt).

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node scripts/update-readings.mjs <folder with the unzipped Unihan files>');
  process.exit(1);
}

/** Every "U+XXXX<TAB>field<TAB>value" line of a Unihan file. */
function* lines(file) {
  for (const line of readFileSync(join(dir, file), 'utf8').split('\n')) {
    if (line === '' || line.startsWith('#')) continue;
    const [code, field, value] = line.split('\t');
    yield [code, field, value];
  }
}

const COMMON = new Set(['kBigFive', 'kGB0', 'kGB1', 'kJis0', 'kJIS0213', 'kKSC0', 'kTGH']);
const wanted = new Set();
const fields = new Map();
const keep = new Set(['kMandarin', 'kCantonese', 'kHangul', 'kSimplifiedVariant', 'kTraditionalVariant']);
for (const file of ['Unihan_OtherMappings.txt', 'Unihan_IRGSources.txt', 'Unihan_Readings.txt', 'Unihan_Variants.txt']) {
  for (const [code, field, value] of lines(file)) {
    if (COMMON.has(field)) wanted.add(code);
    if (keep.has(field)) {
      if (!fields.has(code)) fields.set(code, {});
      fields.get(code)[field] = value;
    }
  }
}
for (const char of readFileSync('data/songs.csv', 'utf8') + readFileSync('data/artists.csv', 'utf8')) {
  if (/[㐀-䶿一-鿿豈-﫿]/.test(char)) wanted.add(`U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`);
}

const letters = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/gi, '').toLowerCase();
const char = (code) => String.fromCodePoint(parseInt(code.slice(2), 16));
const first = (value) => (value ?? '').split(' ')[0];
const variant = (value) => (value ? char(first(value).split('<')[0]) : '');

const rows = [];
for (const code of [...wanted].sort((a, b) => parseInt(a.slice(2), 16) - parseInt(b.slice(2), 16))) {
  const f = fields.get(code) ?? {};
  const row = [
    char(code),
    letters(first(f.kMandarin)),
    letters(first(f.kCantonese)),
    first(f.kHangul).split(':')[0],
    variant(f.kSimplifiedVariant),
    variant(f.kTraditionalVariant),
  ];
  if (row.slice(1).some(Boolean)) rows.push(row.join('\t'));
}
writeFileSync('data/hanzi-readings.tsv', `${rows.join('\n')}\n`);
console.log(`${rows.length} characters`);
