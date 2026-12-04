"""Boil the saved Namu Wiki song-list pages down to one small CSV, so you can check it and send it instead of 2 MB pages.

    python scripts/extract_songs.py [RUN_FOLDER ...] [--out namu-html/extracted-DATE.csv]

RUN_FOLDER: a run folder made by download_pages.py (namu-html/run-.../). Give several (for example a TJ run and a KY
run) to get one CSV. With none, the newest run folder under namu-html/ is used.

Output (nothing under data/ is touched; Claude or you merge it into data/songs.csv by the rules in
docs/data-principles.md):
  <out>             CSV: source (tj / ky), page (the range, e.g. 1001~2000), number, title, artist, sheet, note
  <out minus .csv>.report.txt   per-page counts and anything odd: missing numbers, duplicates, numbers outside the page's
                    range, rows with an unexpected shape.

Columns, as on the Namu Wiki tables: number, title, artist, then a 4th column (`악보` = sheet music, or empty) and a 5th
(a release date, a note such as `60시리즈 이상 모델 적용`, or a footnote like `[1]`). Rows where the title and artist are
"-" are empty number slots: they are not written, only counted in the report. Text is kept exactly as on the page (TJ
titles have no spaces); nothing is cleaned up or guessed here. Standard library only.
"""

import argparse
import csv
import datetime
import re
import sys
from html.parser import HTMLParser
from pathlib import Path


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


def song_rows(rows: list) -> list:
    """Rows that start with a song number."""
    return [r for r in rows if r and re.fullmatch(r"\d{1,6}", r[0])]


def source_of(folder_name: str) -> str:
    if folder_name.startswith("TJ"):
        return "tj"
    if folder_name.startswith("금영"):
        return "ky"
    return "unknown"


def page_range(folder_name: str):
    m = re.search(r"_(\d+)~(\d+)$", folder_name)
    return (int(m.group(1)), int(m.group(2))) if m else None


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

    pages = sorted(p for run in runs for p in run.glob("*/page.html"))
    if not pages:
        print("No page.html files found in those folders.")
        return 1

    report = []
    seen = {}  # (source, number) -> page where first seen
    total = 0
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["source", "page", "number", "title", "artist", "sheet", "note"])
        for page in pages:
            name = page.parent.name
            source, rng = source_of(name), page_range(name)
            short = f"{rng[0]}~{rng[1]}" if rng else name
            rows = song_rows(parse_rows(page.read_text(encoding="utf-8", errors="replace")))
            kept = empty = 0
            numbers = []
            notes = []
            for r in rows:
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
                w.writerow([source, short, num, cells[1], cells[2], "" if cells[3] == "-" else cells[3], cells[4]])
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
