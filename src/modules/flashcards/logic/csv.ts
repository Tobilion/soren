import type { FlashcardItem } from '@/services/flashcards/flashcards.types';

export interface ParsedCsvRow {
  front: string;
  back: string;
  tags: string[];
}

export interface CsvImportReport {
  validRows: ParsedCsvRow[];
  badRows: Array<{ rowNumber: number; reason: string; raw: string }>;
}

/**
 * Parses RFC-4180 CSV text handling UTF-8 BOM, CRLF/LF, and quoted fields with escaped "".
 */
function parseCsvRecords(rawText: string): Array<{ rowNumber: number; fields: string[]; raw: string }> {
  const clean = (rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText).replace(/\r\n/g, '\n');
  const records: Array<{ rowNumber: number; fields: string[]; raw: string }> = [];

  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let recordStart = 0;
  let rowNumber = 1;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') {
        i += 1;
      }
      fields.push(field);
      const rawSlice = clean.slice(recordStart, i);
      if (fields.some((f) => f.trim().length > 0)) {
        records.push({ rowNumber, fields, raw: rawSlice });
      }
      rowNumber += 1;
      fields = [];
      field = '';
      recordStart = i + 1;
    } else {
      field += ch;
    }
  }

  fields.push(field);
  const tailRaw = clean.slice(recordStart);
  if (fields.some((f) => f.trim().length > 0)) {
    records.push({ rowNumber, fields, raw: tailRaw });
  }

  return records;
}

export function parseFlashcardsCsv(rawText: string): CsvImportReport {
  const records = parseCsvRecords(rawText);
  const validRows: ParsedCsvRow[] = [];
  const badRows: Array<{ rowNumber: number; reason: string; raw: string }> = [];

  for (let idx = 0; idx < records.length; idx += 1) {
    const rec = records[idx]!;
    const f0 = (rec.fields[0] ?? '').trim();
    const f1 = (rec.fields[1] ?? '').trim();
    const f2 = (rec.fields[2] ?? '').trim();

    if (
      idx === 0 &&
      f0.toLowerCase() === 'front' &&
      f1.toLowerCase() === 'back' &&
      (f2 === '' || f2.toLowerCase() === 'tags')
    ) {
      continue;
    }

    if (rec.fields.length < 2) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: 'Expected at least 2 columns (front, back).',
        raw: rec.raw,
      });
      continue;
    }
    if (!f0 || !f1) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: !f0 ? 'Front column is empty.' : 'Back column is empty.',
        raw: rec.raw,
      });
      continue;
    }

    const tags = f2
      ? f2
          .split(/[;| ]+/)
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean)
      : [];

    validRows.push({ front: f0, back: f1, tags });
  }

  return { validRows, badRows };
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, '\n');
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function exportFlashcardsCsv(
  cards: Array<Pick<FlashcardItem, 'front' | 'back' | 'tags'>>,
): string {
  const header = 'front,back,tags';
  const rows = cards.map(
    (c) =>
      `${escapeCsvCell(c.front)},${escapeCsvCell(c.back)},${escapeCsvCell((c.tags ?? []).join(';'))}`,
  );
  return [header, ...rows].join('\n');
}

function escapeTsvField(value: string): string {
  return value.replace(/\r?\n/g, '<br>').replace(/\t/g, '    ');
}

export function exportFlashcardsAnkiTsv(
  cards: Array<Pick<FlashcardItem, 'front' | 'back'>>,
): string {
  return cards.map((c) => `${escapeTsvField(c.front)}\t${escapeTsvField(c.back)}`).join('\n');
}
