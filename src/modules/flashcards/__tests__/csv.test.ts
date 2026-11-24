import { describe, expect, it } from 'vitest';
import { exportFlashcardsAnkiTsv, exportFlashcardsCsv, parseFlashcardsCsv } from '../logic/csv';

describe('Flashcards CSV & Anki TSV import/export', () => {
  it('parses UTF-8 BOM, CRLF, quoted commas, and escaped double quotes cleanly', () => {
    const csv =
      '\uFEFFfront,back,tags\r\n' +
      '"What is ""Big-O"", worst case?","Upper bound,\r\non growth rate","algo;bigo"\r\n' +
      'Simple question,Simple answer,tag1\r\n';

    const report = parseFlashcardsCsv(csv);
    expect(report.badRows).toHaveLength(0);
    expect(report.validRows).toHaveLength(2);
    expect(report.validRows[0]).toEqual({
      front: 'What is "Big-O", worst case?',
      back: 'Upper bound,\non growth rate',
      tags: ['algo', 'bigo'],
    });
    expect(report.validRows[1]).toEqual({
      front: 'Simple question',
      back: 'Simple answer',
      tags: ['tag1'],
    });
  });

  it('reports 1-based row numbers for missing columns or blank front/back fields', () => {
    const csv = [
      'front,back,tags',
      'OnlyOneColumn',
      ',Missing front,t1',
      'Missing back,,t2',
      'Good front,Good back,ok',
    ].join('\n');

    const report = parseFlashcardsCsv(csv);
    expect(report.validRows).toHaveLength(1);
    expect(report.badRows.map((b) => b.rowNumber)).toEqual([2, 3, 4]);
  });

  it('round-trips CSV export and formats Anki TSV cleanly', () => {
    const cards = [
      { front: 'Line 1\nLine 2', back: 'Ans\tTabbed', tags: ['os', 'locks'] },
    ];
    const exported = exportFlashcardsCsv(cards);
    const reimported = parseFlashcardsCsv(exported);
    expect(reimported.validRows[0]).toEqual({
      front: 'Line 1\nLine 2',
      back: 'Ans\tTabbed',
      tags: ['os', 'locks'],
    });

    const tsv = exportFlashcardsAnkiTsv(cards);
    expect(tsv).toBe('Line 1<br>Line 2\tAns    Tabbed');
  });
});
