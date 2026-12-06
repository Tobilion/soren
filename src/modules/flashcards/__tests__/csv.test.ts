import { describe, expect, it } from 'vitest';
import {
  exportFlashcardsAnkiTsv,
  exportFlashcardsCsv,
  parseFlashcardsCsv,
  parseFlashcardsImport,
  parseFlashcardsTsv,
} from '../logic/csv';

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
    expect(parseFlashcardsTsv(tsv).validRows[0]).toEqual({
      front: 'Line 1\nLine 2',
      back: 'Ans    Tabbed',
      tags: [],
    });
  });

  it('imports the StudyFlash CSV export and keeps its hierarchy as tags', () => {
    const csv =
      '\uFEFFquestion,answer,topic,course,semester,year\r\n' +
      '"What is ""Big-O"", worst case?","Upper bound, on growth","Algorithms","CSC 301","Alpha","300 Level"\r\n' +
      'What is O(1)?,Constant time,Complexity,CSC 301,Alpha,300 Level\r\n';

    const report = parseFlashcardsCsv(csv);
    expect(report.format).toBe('studyflash-csv');
    expect(report.badRows).toHaveLength(0);
    expect(report.validRows).toHaveLength(2);
    expect(report.validRows[0]).toEqual({
      front: 'What is "Big-O", worst case?',
      back: 'Upper bound, on growth',
      tags: ['year:300_Level', 'semester:Alpha', 'course:CSC_301', 'topic:Algorithms'],
    });
  });

  it('imports Anki TSV, restores line breaks, and skips an optional header', () => {
    const tsv =
      'front\tback\n' +
      'Line 1<br>Line 2\tAns<br />wer\n' +
      'Simple\tAnswer\n';

    const report = parseFlashcardsTsv(tsv);
    expect(report.format).toBe('anki-tsv');
    expect(report.badRows).toHaveLength(0);
    expect(report.validRows).toEqual([
      { front: 'Line 1\nLine 2', back: 'Ans\nwer', tags: [] },
      { front: 'Simple', back: 'Answer', tags: [] },
    ]);
  });

  it('auto-detects CSV, StudyFlash CSV, and Anki TSV without misreading headers', () => {
    expect(parseFlashcardsImport('front,back,tags\nA,B,C').format).toBe('csv');
    expect(parseFlashcardsImport('question,answer,topic\nA,B,T').format).toBe('studyflash-csv');
    expect(parseFlashcardsImport('A\tB\nC\tD').format).toBe('anki-tsv');
    expect(parseFlashcardsImport('A,B\nC,D').format).toBe('csv');
  });

  it('reports malformed TSV rows with 1-based line numbers', () => {
    const report = parseFlashcardsTsv('OnlyOneColumn\n\tMissing front\nMissing back\t\nGood\tBack');
    expect(report.validRows).toHaveLength(1);
    expect(report.badRows.map((row) => row.rowNumber)).toEqual([1, 2, 3]);
  });
});
