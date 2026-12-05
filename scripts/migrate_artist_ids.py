"""One-off migration (5 Dec 2026): give every artist an id and make songs.csv point at artists by id.

Before: songs.csv `artist` held a credit as text ("林俊杰.蔡卓妍", "A,B"), artists.csv held `artist,country`.
After:  artists.csv is `artist,country,id` (one row per artist, ids A000001.., country may be empty; rows that
        already had an id keep it) and songs.csv has `artist_ids` ("A000012;A000013") instead of `artist`.

Usage:  python scripts/migrate_artist_ids.py [report-dir]
Reads data/songs.csv and data/artists.csv in the OLD format, rewrites both, writes reports to report-dir.
Never run twice: the second run finds the new headers and stops without changing anything.
"""
import csv, io, re, sys, unicodedata
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'
REPORT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('artist-id-report')

UNKNOWN_NAMES = {'佚名', '外国歌曲', '群星'}  # stay blank (owner rule, 5 Dec)
RANK = ['KR', 'JP', 'HK', 'TW', 'CN']
KANA = re.compile(r'[\u3040-\u30ff]')
HANGUL = re.compile(r'[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]')
CJK = re.compile(r'[぀-ヿ㐀-鿿가-힣ᄀ-ᇿ㄰-㆏]')
HAN = r'㐀-鿿'
HAN_CH = re.compile(rf'[{HAN}]')


def key(name):
    return unicodedata.normalize('NFKC', name).lower()


def read_rows(path):
    """(kind, payload) per line: comments and blanks are kept in place; rows are parsed."""
    out = []
    for raw in path.read_text(encoding='utf8').splitlines():
        if raw.strip() == '' or re.match(r'#(\s|$)', raw.strip()):
            out.append(('text', raw))
        else:
            out.append(('row', next(csv.reader([raw]))))
    return out


def top_level_split(text, seps):
    """Split on any of `seps` that sit outside brackets. Returns the pieces, stripped."""
    pieces, depth, cur = [], 0, ''
    for i, ch in enumerate(text):
        if ch in '([（':
            depth += 1
        elif ch in ')]）':
            depth = max(0, depth - 1)
        dot_between_han = ch == '.' and 0 < i < len(text) - 1 and HAN_CH.match(text[i - 1]) is not None or ch == '.' and 0 <= i < len(text) - 1 and HAN_CH.match(text[i + 1]) is not None
        if depth == 0 and (ch in seps or dot_between_han):
            pieces.append(cur)
            cur = ''
        else:
            cur += ch
    pieces.append(cur)
    return [p.strip() for p in pieces if p.strip()]


def split_credit(credit, own_rows, has_row):
    """Returns (members, why). `why` is '' for a plain split, or a reason text for a kept-whole credit."""
    text = credit
    text = re.sub(r'\s(?:feat\.?|ft\.?)\s', ',', text, flags=re.I)
    latin = not CJK.search(credit)
    if latin and '&' in text and ',' in text:
        return [credit], 'Latin credit with "," and "&" (band name?)'
    if latin and '&' in text and not has_row(key(credit)) and not any(has_row(key(p)) for p in top_level_split(text, '&')):
        return [credit], 'Latin "&" credit, neither the credit nor a member has a row'
    if latin and '&' in text and has_row(key(credit)):
        return [credit], 'Latin "&" credit with its own row (duo or band name?)'
    members = top_level_split(text, ',，、;/&')
    # " with " and " x " are split only when both sides are written in CJK script (MAN WITH A MISSION, 프로듀스 X 101 stay whole)
    parts = []
    for member in members:
        pair = re.split(r'\s(?:with|x)\s', member, maxsplit=1, flags=re.I)
        parts.extend(pair if len(pair) == 2 and CJK.search(pair[0]) and CJK.search(pair[1]) else [member])
    members = parts
    if re.search(r'\s(?:with|x)\s', credit, flags=re.I) and members == [credit]:
        return [credit], 'has " with " or " x " but not CJK on both sides (name or collab?)'
    if '/' in credit and credit.strip().endswith('/'):
        return [credit], 'name ends with a slash (DISH//)'
    if latin and '/' in credit and any(len(m) <= 3 for m in members):
        return [credit], 'Latin "/" with a very short part (AC/DC?)'
    return (members or [credit]), ''


def main():
    song_lines = read_rows(DATA / 'songs.csv')
    artist_lines = read_rows(DATA / 'artists.csv')
    head = next(p for k, p in song_lines if k == 'row')
    song_head_line = next(i for i, (k, p) in enumerate(song_lines) if k == 'row')
    if head[:2] != ['title', 'artist']:
        sys.exit('songs.csv is not in the old format (title,artist,...). Nothing done.')

    old_country = {}  # key -> (name, country) of the old rows
    old_id = {}  # key -> id the row already has
    for k, p in artist_lines:
        if k == 'row' and p[0] != 'artist':
            old_country[key(p[0])] = (p[0], p[1])
            old_id[key(p[0])] = p[2]

    # 1. split every credit
    credits = {}
    for k, p in song_lines:
        if k == 'row' and p is not head:
            credits[p[1]] = credits.get(p[1], 0) + 1
    split_of, kept_whole = {}, []
    for credit in credits:
        members, why = split_credit(credit, old_country, lambda k_: k_ in old_country)
        split_of[credit] = members
        if why:
            kept_whole.append((credit, credits[credit], why))

    # 2. artists: existing rows keep their place and get ids first; whole-credit rows that were split are replaced by their members
    names = {}  # key -> name (first spelling seen)
    for credit, members in split_of.items():
        for m in members:
            names.setdefault(key(m), m)
    country = {}  # key -> country
    replaced = []  # (old credit row, country, members, inherited)
    for k_, (name, c) in old_country.items():
        if k_ in names and len(split_of.get(name, [])) <= 1 and key(split_of.get(name, [name])[0]) == k_:
            country[k_] = c  # a real single artist (or a kept-whole credit)
    evidence = {}  # member key -> set of credit-row countries it appears under (only where no known member disagrees)
    pending = []
    for credit, members in split_of.items():
        if len(members) > 1 and key(credit) in old_country:
            c = old_country[key(credit)][1]
            known = {country.get(key(m)) for m in members if country.get(key(m))}
            pending.append((credit, c, members, bool(known - {c})))
            if known <= {c}:
                for m in members:
                    if not country.get(key(m)):
                        evidence.setdefault(key(m), set()).add(c)
    # a member takes the credit's country only when every credit it appears in says the same
    conflicts = []
    for k_, found in evidence.items():
        if len(found) == 1:
            country[k_] = next(iter(found))
        else:
            conflicts.append((names[k_], ' / '.join(sorted(found))))
    for credit, c, members, disagree in pending:
        replaced.append((credit, c, members, [m for m in members if country.get(key(m)) == c and key(m) in evidence], disagree))
    # single names that had a row but were never a credit of their own (members only) keep their country
    for k_, (name, c) in old_country.items():
        if k_ in names and k_ not in country and not any(len(m) > 1 and key(cr) == k_ for cr, m in split_of.items()):
            country[k_] = c

    # owner rule 3 (30 Nov) and 5 Dec: a member still without a country: Hangul is KR, kana is JP, Chinese script only is CN
    script_rule = []
    conflict_names = {name for name, _ in conflicts}  # credits disagree: leave blank for the owner
    for k_, name in names.items():
        if country.get(k_) or k_ in old_country or name in UNKNOWN_NAMES or name in conflict_names:
            continue
        rule = 'KR' if HANGUL.search(name) else 'JP' if KANA.search(name) else 'CN' if CJK.search(name) else ''
        if rule:
            country[k_] = rule
            script_rule.append((name, rule))

    # 3. write artists.csv: old rows in place (single artists), then the new ones
    ids = {}
    next_id = [max(int(v[1:]) for v in old_id.values()) + 1]

    def new_id(k_):
        ids[k_] = f'A{next_id[0]:06d}'
        next_id[0] += 1

    out = ['artist,country,id']
    header_done = False
    for k, p in artist_lines:
        if k == 'text':
            out.append(p)
        elif p[0] == 'artist':
            continue
        else:
            k_ = key(p[0])
            if k_ in names and k_ not in ids and k_ in country:
                ids[k_] = old_id[k_]
                out.append(','.join(csv_field(x) for x in (names[k_], country[k_], ids[k_])))
    # the header must stay before the rows: move it to just after the leading comments
    lead = []
    while out[1:] and out[1].startswith('#'):
        lead.append(out.pop(1))
    out = out[:0] + lead + [out[0]] + out[1:]
    added = sorted((k_ for k_ in names if k_ not in ids), key=lambda k_: names[k_])
    out.append('# Added by the artist-id migration: members of split credits and artists with no country yet. Fill the country when you are about 90% sure.')
    for k_ in added:
        new_id(k_)
        out.append(','.join(csv_field(x) for x in (names[k_], country.get(k_, ''), ids[k_])))
    (DATA / 'artists.csv').write_text('\n'.join(out) + '\n', encoding='utf8')

    # 4. write songs.csv
    new_head = ['title', 'artist_ids'] + head[2:]
    song_out = []
    for k, p in song_lines:
        if k == 'text':
            song_out.append(p.replace('title,artist,tj,ky,aliases', 'title,artist_ids,tj,ky,aliases'))
        elif p is head:
            song_out.append(','.join(new_head))
        else:
            row = [p[0], ';'.join(ids[key(m)] for m in split_of[p[1]])] + p[2:]
            song_out.append(','.join(csv_field(x) for x in row))
    (DATA / 'songs.csv').write_text('\n'.join(song_out) + '\n', encoding='utf8')

    # 5. reports
    REPORT.mkdir(parents=True, exist_ok=True)
    with open(REPORT / 'kept-whole.csv', 'w', encoding='utf8', newline='') as f:
        w = csv.writer(f)
        w.writerow(['credit', 'songs', 'why kept as one artist'])
        w.writerows(sorted(kept_whole))
    with open(REPORT / 'split-credits.csv', 'w', encoding='utf8', newline='') as f:
        w = csv.writer(f)
        w.writerow(['old credit row', 'its country', 'split into', 'members that took the credit country', 'known members disagree with it'])
        for cr, c, m, inh, dis in sorted(replaced):
            w.writerow([cr, c, ' | '.join(m), ' | '.join(inh), 'YES' if dis else ''])
    with open(REPORT / 'country-by-script.csv', 'w', encoding='utf8', newline='') as f:
        w = csv.writer(f)
        w.writerow(['new artist (from a split credit)', 'country by script rule'])
        w.writerows(sorted(script_rule))
    with open(REPORT / 'country-conflicts.csv', 'w', encoding='utf8', newline='') as f:
        w = csv.writer(f)
        w.writerow(['artist', 'countries of the credits it appears in (left blank unless the script rule applies)'])
        w.writerows(sorted(conflicts))
    print(f'artists: {len(ids)} ({len(added)} new), credits split: {sum(1 for m in split_of.values() if len(m) > 1)}, kept whole: {len(kept_whole)}')


def csv_field(x):
    return '"' + x.replace('"', '""') + '"' if re.search(r'[",\n]', x) or x != x.strip() else x


if __name__ == '__main__':
    main()
