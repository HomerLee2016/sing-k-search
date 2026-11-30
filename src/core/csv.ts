// A small CSV reader for data/songs.csv: commas between fields, "double quotes" around a field
// that holds a comma or a quote ("" inside quotes is one quote). Lines starting with "# " (or a lone #) are comments; #name is data.

export interface CsvLine {
  /** 1-based line number in the file, for error messages. */
  line: number;
  fields: string[];
}

export interface CsvFile {
  /** Comment lines without the leading #, trimmed. */
  comments: string[];
  rows: CsvLine[];
}

export class CsvError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(`Line ${line}: ${message}`);
  }
}

/** Splits one line into fields. Throws CsvError on an unclosed quote. */
export function parseCsvLine(text: string, line: number): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.trim() === '') {
      quoted = true;
      field = '';
    } else if (char === ',') {
      fields.push(field.trim());
      field = '';
    } else {
      field += char;
    }
    i += 1;
  }
  if (quoted) throw new CsvError('a quote (") is opened but never closed', line);
  fields.push(field.trim());
  return fields;
}

/** Reads a whole file. Blank lines are skipped; "# " lines are comments. */
export function parseCsv(text: string): CsvFile {
  const comments: string[] = [];
  const rows: CsvLine[] = [];
  text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = index + 1;
      const trimmed = raw.trim();
      if (trimmed === '') return;
      if (/^#(\s|$)/.test(trimmed)) {
        comments.push(trimmed.slice(1).trim());
        return;
      }
      rows.push({ line, fields: parseCsvLine(raw, line) });
    });
  return { comments, rows };
}
