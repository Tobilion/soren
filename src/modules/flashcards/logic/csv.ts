import type { FlashcardItem } from '@/services/flashcards/flashcards.types';

export interface ParsedCsvRow {
  front: string;
  back: string;
  tags: string[];
}

export type FlashcardsImportFormat = 'csv' | 'studyflash-csv' | 'anki-tsv';

export interface CsvImportReport {
  format: FlashcardsImportFormat;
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

interface CsvTagColumn {
  name: string;
  index: number;
}

interface CsvLayout {
  format: FlashcardsImportFormat;
  frontIndex: number;
  backIndex: number;
  tagColumns: CsvTagColumn[];
  skipFirst: boolean;
}

const STUDYFLASH_TAG_COLUMNS = ['year', 'semester', 'course', 'topic'] as const;

function parseTagField(value: string): string[] {
  return value
    .split(/[;| ]+/)
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter(Boolean);
}

function detectCsvLayout(fields: string[]): CsvLayout {
  const normalized = fields.map((field) => field.trim().toLowerCase());

  if (
    normalized[0] === 'front' &&
    normalized[1] === 'back' &&
    (normalized[2] === undefined || normalized[2] === '' || normalized[2] === 'tags')
  ) {
    return {
      format: 'csv',
      frontIndex: 0,
      backIndex: 1,
      tagColumns: normalized[2] === 'tags' ? [{ name: 'tags', index: 2 }] : [],
      skipFirst: true,
    };
  }

  if (normalized[0] === 'question' && normalized[1] === 'answer') {
    return {
      format: 'studyflash-csv',
      frontIndex: 0,
      backIndex: 1,
      tagColumns: STUDYFLASH_TAG_COLUMNS.map((name) => ({
        name,
        index: normalized.indexOf(name),
      })).filter((column) => column.index >= 0),
      skipFirst: true,
    };
  }

  return {
    format: 'csv',
    frontIndex: 0,
    backIndex: 1,
    tagColumns: fields.length > 2 ? [{ name: 'tags', index: 2 }] : [],
    skipFirst: false,
  };
}

function studyFlashTags(fields: string[], tagColumns: CsvTagColumn[]): string[] {
  return tagColumns
    .map(({ name, index }) => {
      const value = (fields[index] ?? '').trim();
      return value ? `${name}:${value.replace(/[;|,\s]+/g, '_')}` : '';
    })
    .filter(Boolean);
}

export function parseFlashcardsCsv(rawText: string): CsvImportReport {
  const records = parseCsvRecords(rawText);
  const layout = records[0]
    ? detectCsvLayout(records[0].fields)
    : { format: 'csv' as const, frontIndex: 0, backIndex: 1, tagColumns: [], skipFirst: false };
  const validRows: ParsedCsvRow[] = [];
  const badRows: Array<{ rowNumber: number; reason: string; raw: string }> = [];

  for (let idx = 0; idx < records.length; idx += 1) {
    if (idx === 0 && layout.skipFirst) continue;

    const rec = records[idx]!;
    const front = (rec.fields[layout.frontIndex] ?? '').trim();
    const back = (rec.fields[layout.backIndex] ?? '').trim();

    if (rec.fields.length <= Math.max(layout.frontIndex, layout.backIndex)) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: 'Expected at least 2 columns (front, back).',
        raw: rec.raw,
      });
      continue;
    }
    if (!front || !back) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: !front ? 'Front column is empty.' : 'Back column is empty.',
        raw: rec.raw,
      });
      continue;
    }

    const tags =
      layout.format === 'studyflash-csv'
        ? studyFlashTags(rec.fields, layout.tagColumns)
        : layout.tagColumns.length > 0
          ? parseTagField(rec.fields[layout.tagColumns[0]!.index] ?? '')
          : [];

    validRows.push({ front, back, tags });
  }

  return { format: layout.format, validRows, badRows };
}

function parseTsvRecords(rawText: string): Array<{ rowNumber: number; fields: string[]; raw: string }> {
  const clean = (rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText).replace(/\r\n/g, '\n');
  const records: Array<{ rowNumber: number; fields: string[]; raw: string }> = [];

  clean.split('\n').forEach((raw, index) => {
    if (raw.trim().length === 0) return;
    records.push({ rowNumber: index + 1, fields: raw.split('\t'), raw });
  });

  return records;
}

function decodeAnkiBreaks(value: string): string {
  return value.replace(/<br\s*\/?>/gi, '\n');
}

export function parseFlashcardsTsv(rawText: string): CsvImportReport {
  const records = parseTsvRecords(rawText);
  const first = records[0];
  const skipFirst =
    first !== undefined &&
    ((first.fields[0]?.trim().toLowerCase() === 'front' &&
      first.fields[1]?.trim().toLowerCase() === 'back') ||
      (first.fields[0]?.trim().toLowerCase() === 'question' &&
        first.fields[1]?.trim().toLowerCase() === 'answer'));

  const validRows: ParsedCsvRow[] = [];
  const badRows: Array<{ rowNumber: number; reason: string; raw: string }> = [];

  for (let idx = 0; idx < records.length; idx += 1) {
    if (idx === 0 && skipFirst) continue;

    const rec = records[idx]!;
    if (rec.fields.length < 2) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: 'Expected at least 2 tab-separated columns (front, back).',
        raw: rec.raw,
      });
      continue;
    }

    const front = decodeAnkiBreaks((rec.fields[0] ?? '').trim());
    const back = decodeAnkiBreaks((rec.fields[1] ?? '').trim());
    if (!front || !back) {
      badRows.push({
        rowNumber: rec.rowNumber,
        reason: !front ? 'Front column is empty.' : 'Back column is empty.',
        raw: rec.raw,
      });
      continue;
    }

    const tags = rec.fields[2] ? parseTagField(decodeAnkiBreaks(rec.fields[2])) : [];
    validRows.push({ front, back, tags });
  }

  return { format: 'anki-tsv', validRows, badRows };
}

/**
 * Detects the format the user pasted. StudyFlash exports `question,answer,...`
 * CSV or headerless two-column Anki TSV; Soren's own CSV starts with
 * `front,back,tags`. JSON is not accepted because StudyFlash has no JSON export.
 */
export function parseFlashcardsImport(rawText: string): CsvImportReport {
  const clean = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
  const firstLine = clean.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const normalized = firstLine.trimStart().toLowerCase().replace(/^"/, '');

  if (normalized.startsWith('front,') || normalized.startsWith('question,')) {
    return parseFlashcardsCsv(rawText);
  }
  if (firstLine.includes('\t')) {
    return parseFlashcardsTsv(rawText);
  }
  return parseFlashcardsCsv(rawText);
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
