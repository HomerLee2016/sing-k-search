"""Boil the saved Namu Wiki song-list pages down to one small CSV, so you can check it and send it instead of 2 MB pages.

    python scripts/extract_songs.py [RUN_FOLDER ...] [--out namu-html/extracted-DATE.csv]

RUN_FOLDER: a run folder made by download_pages.py (namu-html/run-.../), or any folder or .html file you saved by hand
(Ctrl+S). The format is found from the page itself (its address and its tables), not from the file name. Give several (for example a TJ run, a KY run and
an artist-pages run) to get one CSV. With none, the newest run folder under namu-html/ is used.

Three kinds of page, told apart by the page's own address (the Namu Wiki page name) and shown in the `source` column:
  tj, ky   the number lists ("TJ미디어/노래방 수록 목록/1000~1999", "금영엔터테인먼트/..."): rows start with the song number,
           then title, artist, sheet and note.
  artist   one artist's page ("<artist>/노래방 수록 목록", e.g. back number or BEAST): a table whose header row has
           "곡 제목", "TJ" and "금영" (and sometimes "앨범"). The artist is the page name. Both numbers sit on one row. Cells
           that span rows or columns (the album, or an "X" over both numbers) are expanded, so every song gets its album and
           its numbers. Songs with no number on either machine are counted in the report, not written.

Output (nothing under data/ is touched; Claude or you merge it into data/songs.csv by the rules in
docs/data-principles.md):
  <out>             CSV: source, page, artist, title, tj, ky, album, sheet, note
  <out minus .csv>.report.txt   per-page counts and anything odd: missing numbers, duplicates, numbers outside the page's
                    range, rows with an unexpected shape.

For tj / ky pages only one of `tj` / `ky` is filled (the other column is empty). `page` is the range (1001~2000) or the
artist page name. For tj / ky pages the 4th column goes to `sheet` (`악보` = sheet music, or empty) and the 5th to `note` (a
release date, a note, or a footnote like `[1]`). On artist pages `note` holds the machine markers (`tj:ⓗ` = only on newer
TJ machines, `ky:ⓢ` = only on LiVEN / KMS-Q500R) and any extra column. A number written `X`, `XXX` or `-` means "not on that
machine" and is left empty. Rows where the title and artist are "-" are empty number slots: counted, not written. Text is
kept exactly as on the page (TJ titles have no spaces); nothing is cleaned up or guessed here. Standard library only.
"""

import argparse
import csv
import datetime
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse


class TableParser(HTMLParser):
    """Collects the rows (lists of cell texts) of every table, nested ones included."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []
        self._tables = []  # stack of [current_row or None, current_cell or None]
        self._skip = 0  # depth inside <script> / <style>

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._skip += 1
        elif tag == "table":
            self._tables.append([None, None])
        elif self._tables:
            state = self._tables[-1]
            if tag == "tr":
                state[0] = []
            elif tag in ("td", "th") and state[0] is not None:
                state[1] = []
            elif tag == "br" and state[1] is not None:
                state[1].append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._skip = max(0, self._skip - 1)
        elif tag == "table" and self._tables:
            self._tables.pop()
        elif self._tables:
            state = self._tables[-1]
            if tag in ("td", "th") and state[1] is not None and state[0] is not None:
                state[0].append(" ".join("".join(state[1]).split()))
                state[1] = None
            elif tag == "tr" and state[0] is not None:
                self.rows.append(state[0])
                state[0] = None

    def handle_data(self, data):
        if self._tables and not self._skip and self._tables[-1][1] is not None:
            self._tables[-1][1].append(data)


def parse_rows(html: str) -> list:
    parser = TableParser()
    parser.feed(html)
    return parser.rows


class GridParser(HTMLParser):
    """Collects every table as a grid of cell texts, with rowspan / colspan cells expanded into each slot they cover."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []  # finished tables: list of rows, each a list of strings
        self._stack = []  # open tables: dicts with rows, row (cells so far), cell, pending
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._skip += 1
        elif tag == "table":
            self._stack.append({"rows": [], "row": None, "cell": None, "pending": {}, "attrs": None})
        elif self._stack:
            t = self._stack[-1]
            if tag == "tr":
                t["row"] = []
            elif tag in ("td", "th") and t["row"] is not None:
                a = dict(attrs)
                t["cell"] = []
                t["attrs"] = (_span(a.get("colspan")), _span(a.get("rowspan")))
            elif tag == "br" and t["cell"] is not None:
                t["cell"].append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._skip = max(0, self._skip - 1)
        elif tag == "table" and self._stack:
            self.tables.append(self._stack.pop()["rows"])
        elif self._stack:
            t = self._stack[-1]
            if tag in ("td", "th") and t["cell"] is not None and t["row"] is not None:
                t["row"].append((" ".join("".join(t["cell"]).split()),) + t["attrs"])
                t["cell"] = None
            elif tag == "tr" and t["row"] is not None:
                t["rows"].append(_expand_row(t["row"], t["pending"]))
                t["row"] = None

    def handle_data(self, data):
        if self._stack and not self._skip and self._stack[-1]["cell"] is not None:
            self._stack[-1]["cell"].append(data)


def _span(value) -> int:
    try:
        return max(1, int(value))
    except (TypeError, ValueError):
        return 1


def _expand_row(cells: list, pending: dict) -> list:
    """Place cells (text, colspan, rowspan) in columns, skipping columns still covered by a cell from a row above."""
    out = []
    col = 0

    def fill_pending():
        nonlocal col
        while col in pending:
            text, left = pending[col]
            out.append(text)
            if left <= 1:
                del pending[col]
            else:
                pending[col] = (text, left - 1)
            col += 1

    for text, colspan, rowspan in cells:
        fill_pending()
        for k in range(colspan):
            out.append(text)
            if rowspan > 1:
                pending[col + k] = (text, rowspan - 1)
        col += colspan
    fill_pending()
    return out


def parse_grids(html: str) -> list:
    parser = GridParser()
    parser.feed(html)
    return parser.tables


MARKS = "ⓗⓢ"
NONE_WORDS = {"", "X", "XXX", "-"}


def clean_number(raw: str):
    """-> (digits or "", marker text, problem or ""). `95203ⓗ` -> ("95203", "ⓗ", "")."""
    text = raw.strip()
    marks = "".join(ch for ch in text if ch in MARKS)
    text = "".join(ch for ch in text if ch not in MARKS).strip()
    if text.upper() in NONE_WORDS:
        return "", marks, ""
    if re.fullmatch(r"\d{1,6}", text):
        return text, marks, ""
    return "", marks, f"unexpected number text {raw!r}"


def artist_page_rows(html: str):
    """Songs of one artist page: (list of dicts with title, tj, ky, album, note), (list of report notes), count without numbers."""
    songs, notes, nonum = [], [], 0
    found_header = False
    for grid in parse_grids(html):
        header = next((i for i, r in enumerate(grid) if "곡 제목" in r and "TJ" in r and ("금영" in r or "KY" in r)), None)
        if header is None:
            continue
        found_header = True
        h = grid[header]
        ky_label = "금영" if "금영" in h else "KY"
        c_title, c_tj, c_ky = h.index("곡 제목"), h.index("TJ"), h.index(ky_label)
        c_album = h.index("앨범") if "앨범" in h else None
        extra = [i for i in range(len(h)) if h[i] not in ("곡 제목", "TJ", ky_label, "앨범") and h[i] != ""]
        for r in grid[header + 1:]:
            r = r + [""] * (len(h) - len(r))
            title = r[c_title].strip()
            if not title or title.startswith("총 "):
                continue
            tj, tjm, tjp = clean_number(r[c_tj])
            ky, kym, kyp = clean_number(r[c_ky])
            for problem in (tjp, kyp):
                if problem:
                    notes.append(f"  {title}: {problem}")
            if not tj and not ky:
                nonum += 1
                continue
            note = " | ".join(x for x in (f"tj:{tjm}" if tjm else "", f"ky:{kym}" if kym else "",
                                         *[f"{h[i]}: {r[i]}" for i in extra if r[i].strip()]) if x)
            songs.append({"title": title, "tj": tj, "ky": ky, "album": r[c_album].strip() if c_album is not None else "", "note": note})
    if not found_header:
        notes.append("  no song table found (no header row with 곡 제목 / TJ / 금영)")
    return songs, notes, nonum


def song_rows(rows: list) -> list:
    """Rows that start with a song number."""
    return [r for r in rows if r and re.fullmatch(r"\d{1,6}", r[0])]


def source_of(folder_name: str) -> str:
    if folder_name.startswith("TJ"):
        return "tj"
    if folder_name.startswith("금영"):
        return "ky"
    return "artist"


def artist_name(folder_name: str) -> str:
    """'back number_노래방 수록 목록' -> 'back number'."""
    return re.sub(r"_노래방 수록 목록$", "", folder_name)


def page_range(folder_name: str):
    m = re.search(r"_(\d+)~(\d+)$", folder_name)
    return (int(m.group(1)), int(m.group(2))) if m else None


def page_name_from_html(html: str, fallback: str) -> str:
    """The Namu Wiki page name from the page's own address (canonical link), written like a download folder name:
    '.../w/TJ%EB%AF%B8.../1~999' -> 'TJ미디어_노래방 수록 목록_1~999'. Falls back to the <title>, then to `fallback`."""
    m = re.search(r'rel="canonical"\s+href="([^"]+)"', html) or re.search(r'property="og:url"\s+content="([^"]+)"', html)
    if m:
        path = unquote(urlparse(m.group(1)).path)
        path = re.sub(r"^/w/", "", path)
        name = "_".join(p for p in path.split("/") if p)
        if name:
            return name
    m = re.search(r"<title>(.*?)</title>", html, re.S)
    if m:
        title = re.sub(r"\s*-\s*나무위키\s*$", "", m.group(1).strip())
        name = "_".join(p for p in title.split("/") if p)
        if name:
            return name
    return fallback


def find_pages(paths: list) -> list:
    """Every saved .html under the given folders or files. Skips browser asset folders (`..._files`)."""
    found = []
    for path in paths:
        if path.is_file():
            found.append(path)
        else:
            found += [f for f in path.rglob("*.html") if not any(part.endswith("_files") or part.startswith(".") for part in f.relative_to(path).parts)]
    return sorted(set(found))


def find_newest_run(root: Path):
    runs = sorted((d for d in root.glob("run-*") if d.is_dir()), key=lambda d: d.stat().st_mtime, reverse=True)
    return runs[0] if runs else None


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract song rows from saved Namu Wiki pages into one CSV.")
    ap.add_argument("runs", nargs="*", help="run folders (default: the newest under namu-html/)")
    ap.add_argument("--root", default="namu-html")
    ap.add_argument("--out", help="CSV to write (default: namu-html/extracted-<time>.csv)")
    args = ap.parse_args()

    runs = [Path(r) for r in args.runs]
    if not runs:
        newest = find_newest_run(Path(args.root))
        if newest is None:
            print(f"No run folder found under {args.root}/. Run scripts/download_pages.py first, or give a folder.")
            return 1
        runs = [newest]
        print(f"Using the newest run folder: {newest}")
    out = Path(args.out) if args.out else Path(args.root) / f"extracted-{datetime.datetime.now():%Y%m%d-%H%M%S}.csv"
    report_path = out.with_suffix("").with_name(out.stem + ".report.txt")

    pages = find_pages(runs)
    if not pages:
        print("No .html files found in those folders.")
        return 1

    report = []
    seen = {}  # (source, number) -> page where first seen
    total = 0
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["source", "page", "artist", "title", "tj", "ky", "album", "sheet", "note"])
        for page in pages:
            html = page.read_text(encoding="utf-8", errors="replace")
            fallback = page.parent.name if page.name == "page.html" else page.stem
            name = page_name_from_html(html, fallback)
            source, rng = source_of(name), page_range(name)
            kept = empty = 0
            numbers = []
            notes = []
            if source == "artist":
                artist = artist_name(name)
                songs, notes, empty = artist_page_rows(html)
                for sg in songs:
                    w.writerow(["artist", artist, artist, sg["title"], sg["tj"], sg["ky"], sg["album"], "", sg["note"]])
                    kept += 1
                total += kept
                report.append(f"{name}: {kept} songs with a number, {empty} songs with no number on either machine")
                report.extend(notes)
                continue
            short = f"{rng[0]}~{rng[1]}" if rng else name
            for r in song_rows(parse_rows(html)):
                num = int(r[0])
                numbers.append(num)
                cells = (r + [""] * 5)[:5]
                if len(r) != 5:
                    notes.append(f"  number {num}: {len(r)} columns instead of 5 -> {r}")
                if rng and not rng[0] <= num <= rng[1]:
                    notes.append(f"  number {num} is outside the page range {rng[0]}~{rng[1]}")
                if cells[1] in ("-", "") and cells[2] in ("-", ""):
                    empty += 1
                    continue
                key = (source, num)
                if key in seen:
                    where = "again on this page" if seen[key] == name else f"also on {seen[key]}"
                    notes.append(f"  number {num} has two songs, {where} (both rows are kept)")
                seen.setdefault(key, name)
                w.writerow([source, short, cells[2], cells[1], num if source == "tj" else "", num if source == "ky" else "",
                            "", "" if cells[3] == "-" else cells[3], cells[4]])
                kept += 1
            total += kept
            missing = []
            if rng:
                have = set(numbers)
                missing = [n for n in range(rng[0], rng[1] + 1) if n not in have]
            report.append(f"{name}: {kept} songs, {empty} empty slots, {len(missing)} numbers not on the page")
            if missing:
                shown = ", ".join(map(str, missing[:20])) + (" ..." if len(missing) > 20 else "")
                report.append(f"  not on the page: {shown}")
            report.extend(notes)

    report.append(f"\nTotal: {total} songs from {len(pages)} pages -> {out}")
    report_path.write_text("\n".join(report) + "\n", encoding="utf-8")
    print("\n".join(report))
    print(f"Report saved to {report_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
