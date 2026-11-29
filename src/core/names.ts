// Japanese surnames written in kanji, and the other ways the same surname is written.
// Kanji readings depend on the name (there is no reliable per-character reading), so this is a short list
// of common surnames and of artists' surnames, written by hand. 高梨 and 小鳥遊 are both Takanashi, so either one finds the other.
// A surname missing here is still found by its characters; add one line to make it findable by sound.

import { kanaRomaji } from './kana';
import type { Derived } from './han';

/** The romaji first, then every way the surname is written. */
const GROUPS: readonly (readonly [string, ...string[]])[] = [
  ['takanashi', '高梨', '小鳥遊'], ['sato', '佐藤'], ['suzuki', '鈴木'], ['takahashi', '高橋', '髙橋'],
  ['tanaka', '田中'], ['ito', '伊藤', '伊東'], ['watanabe', '渡辺', '渡邊', '渡邉'], ['yamamoto', '山本'],
  ['nakamura', '中村'], ['kobayashi', '小林'], ['kato', '加藤'], ['yoshida', '吉田'],
  ['yamada', '山田'], ['sasaki', '佐々木', '佐佐木'], ['yamaguchi', '山口'], ['matsumoto', '松本'],
  ['inoue', '井上', '井ノ上'], ['kimura', '木村'], ['hayashi', '林'], ['saito', '斎藤', '斉藤', '齋藤', '齊藤'],
  ['shimizu', '清水'], ['yamazaki', '山崎', '山﨑'], ['mori', '森'], ['ikeda', '池田'],
  ['hashimoto', '橋本'], ['abe', '阿部', '安倍'], ['ishikawa', '石川'], ['yamashita', '山下'],
  ['nakajima', '中島', '中嶋'], ['ishii', '石井'], ['ogawa', '小川'], ['maeda', '前田'], ['okada', '岡田'],
  ['hasegawa', '長谷川'], ['fujita', '藤田'], ['goto', '後藤'], ['kondo', '近藤'], ['murakami', '村上'],
  ['endo', '遠藤'], ['aoki', '青木'], ['sakamoto', '坂本', '阪本'], ['fukuda', '福田'],
  ['ota', '太田', '大田'], ['nishimura', '西村'], ['fujii', '藤井'], ['kaneko', '金子'], ['okamoto', '岡本'],
  ['fujiwara', '藤原'], ['miura', '三浦'], ['nakano', '中野'], ['harada', '原田'], ['matsuda', '松田'],
  ['takeuchi', '竹内'], ['ono', '小野', '大野'], ['tamura', '田村'], ['nakayama', '中山'], ['wada', '和田'],
  ['ishida', '石田'], ['ueda', '上田'], ['morita', '森田'], ['hara', '原'], ['shibata', '柴田'],
  ['sakai', '酒井', '堺'], ['kudo', '工藤'], ['yokoyama', '横山'], ['miyazaki', '宮崎', '宮﨑'],
  ['miyamoto', '宮本'], ['uchida', '内田', '內田'], ['takagi', '高木'], ['taniguchi', '谷口'], ['imai', '今井'],
  ['takeda', '武田'], ['masuda', '増田', '益田'], ['takada', '高田', '髙田'], ['maruyama', '丸山'],
  ['sugiyama', '杉山'], ['murata', '村田'], ['otsuka', '大塚'], ['hirano', '平野'], ['sugawara', '菅原'],
  ['kojima', '小島', '児島'], ['matsui', '松井'], ['chiba', '千葉'], ['iwasaki', '岩崎'],
  ['sakurai', '桜井', '櫻井'], ['noguchi', '野口'], ['matsuo', '松尾'], ['nomura', '野村'],
  ['kinoshita', '木下'], ['kikuchi', '菊地', '菊池'], ['sano', '佐野'], ['ando', '安藤'],
  ['yamauchi', '山内', '山內'], ['nagai', '永井'], ['hamada', '浜田', '濱田'], ['shimada', '島田', '嶋田'],
  ['nishida', '西田'], ['fukushima', '福島'], ['okubo', '大久保'], ['komatsu', '小松'], ['yoshikawa', '吉川'],
  ['kuroda', '黒田', '黑田'], ['kubo', '久保'], ['tsuchiya', '土屋'], ['hirai', '平井'], ['kawaguchi', '川口'],
  ['akiyama', '秋山'], ['hamasaki', '浜崎', '濱崎', '浜﨑'], ['utada', '宇多田'], ['shiina', '椎名'],
  ['hisaishi', '久石'], ['matsutoya', '松任谷'], ['kuwata', '桑田'], ['misora', '美空'], ['itsuki', '五木'],
  ['kitajima', '北島'], ['okamura', '岡村'], ['fukuyama', '福山'], ['yonezu', '米津'], ['hoshino', '星野'],
  ['nagabuchi', '長渕', '長淵'], ['hikawa', '氷川'], ['tendo', '天童'], ['ishihara', '石原'], ['yashiro', '八代'],
  ['koda', '倖田'], ['amuro', '安室'], ['arai', '荒井'], ['oda', '小田'], ['yazawa', '矢沢', '矢澤'],
  ['tamaki', '玉置'], ['makihara', '槇原', '槙原'], ['kubota', '久保田'], ['tokunaga', '徳永', '德永'],
  ['domoto', '堂本'], ['kusanagi', '草彅', '草なぎ'], ['katori', '香取'], ['inagaki', '稲垣', '稻垣'],
  ['nakai', '中居'], ['matsuoka', '松岡'], ['kawai', '河合'], ['kitano', '北野'], ['hirose', '広瀬', '廣瀬'],
  ['mizuno', '水野'], ['sekiguchi', '関口', '關口'], ['aizawa', '相沢', '相澤'], ['nagase', '永瀬'],
  ['ogura', '小倉'], ['aso', '麻生'], ['asano', '浅野', '淺野'], ['tsunoda', '角田'], ['wakabayashi', '若林'],
];

const BY_KANJI = new Map<string, (typeof GROUPS)[number]>();
for (const group of GROUPS) for (const kanji of group.slice(1)) BY_KANJI.set(kanji, group);

/** Ways to find an artist or title that starts with a listed Japanese surname: its romaji (with the rest in romaji too),
 * and the other kanji spellings of the same surname. Nothing for any other text. */
export function surnameDerived(raw: string): Derived[] {
  const text = raw.trim();
  // The longest listed surname the text starts with (長谷川 before 長).
  let kanji = '';
  for (const length of [3, 2, 1]) {
    if (BY_KANJI.has(text.slice(0, length))) {
      kanji = text.slice(0, length);
      break;
    }
  }
  if (!kanji) return [];
  const [romaji, ...spellings] = BY_KANJI.get(kanji) as (typeof GROUPS)[number];
  const rest = text.slice(kanji.length);
  const { hepburn, initials } = kanaRomaji(rest.toLowerCase());
  const found: Derived[] = [{ text: romaji + hepburn, initials: romaji[0] + initials, latin: true }];
  for (const spelling of spellings) if (spelling !== kanji) found.push({ text: spelling + rest, initials: '' });
  return found;
}
