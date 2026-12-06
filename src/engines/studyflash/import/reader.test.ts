import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { readStudyFlashSource } from './reader';

const LEGACY_SCHEMA = `
CREATE TABLE years (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL
);
CREATE TABLE semesters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES years(id),
  label TEXT NOT NULL
);
CREATE TABLE courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  semester_id INTEGER NOT NULL REFERENCES semesters(id),
  name TEXT NOT NULL,
  code TEXT DEFAULT ''
);
CREATE TABLE topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id),
  name TEXT NOT NULL,
  notes_link TEXT,
  deck_color TEXT
);
CREATE TABLE flashcards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics(id),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval REAL NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  tags_json TEXT,
  custom_flag TEXT
);
CREATE TABLE review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flashcard_id INTEGER NOT NULL REFERENCES flashcards(id),
  reviewed_at TEXT NOT NULL,
  quality_rating INTEGER NOT NULL,
  source TEXT
);
CREATE TABLE study_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER REFERENCES courses(id),
  started_at TEXT NOT NULL,
  duration_min INTEGER,
  kind TEXT
);
CREATE TABLE tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flashcard_id INTEGER NOT NULL,
  tag TEXT
);
CREATE TABLE media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flashcard_id INTEGER NOT NULL,
  side TEXT,
  data_url TEXT
);
`;

const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo=';

const dirs: string[] = [];

function tempDb(): { file: string; db: DatabaseSync } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-sf-reader-'));
  dirs.push(dir);
  const file = path.join(dir, 'studyflash.db');
  const db = new DatabaseSync(file);
  return { file, db };
}

afterEach(() => {
  while (dirs.length > 0) {
    fs.rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

function createAnomalyFixture(): string {
  const { file, db } = tempDb();
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(LEGACY_SCHEMA);
  db.exec(`
    INSERT INTO years (id, label) VALUES (1, '100 Level');
    INSERT INTO semesters (id, year_id, label) VALUES (1, 1, 'First Semester');
    INSERT INTO semesters (id, year_id, label) VALUES (2, 99, 'Orphan Semester');
    INSERT INTO courses (id, semester_id, name, code) VALUES (1, 1, 'CSC 101', 'CSC101');
    INSERT INTO topics (id, course_id, name, notes_link, deck_color)
      VALUES (1, 1, 'Algorithms', 'notes://algorithms', 'blue');
    INSERT INTO topics (id, course_id, name, notes_link, deck_color)
      VALUES (2, 1, '', 'notes://empty', 'red');
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (1, 1, 'What is 2 + 2?', '4', 2.5, 6, 2, '2026-01-01 00:00:00', '2025-12-01 10:00:00', '["math","math"]', 'keep-me');
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (2, 1, 'What is 2 + 2?', '4', 1.5, 1, 1, '2026-01-02 00:00:00', '2025-12-02 10:00:00', NULL, NULL);
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (3, 1, 'Missing answer', '', 2.5, 0, 0, '2026-01-03 00:00:00', '2025-12-03 10:00:00', NULL, NULL);
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (4, 1, '${'\uFEFF'}BOM question', '${'\uFFFD'}garble', 2.5, 0, 0, '2026-01-04 00:00:00', '2025-12-04 10:00:00', NULL, NULL);
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (5, 999, 'Orphan topic card', 'answer', 2.5, 0, 0, '2026-01-05 00:00:00', '2025-12-05 10:00:00', NULL, NULL);
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (6, 1, 'Invalid scheduling', 'answer', 1.0, -5, -2, '', 'not-a-date', NULL, NULL);
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at, tags_json, custom_flag)
      VALUES (7, 2, 'Unnamed topic card', 'answer', 2.5, 0, 0, '2026-01-07 00:00:00', '2025-12-07 10:00:00', NULL, NULL);

    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating, source)
      VALUES (1, 1, '2026-01-01 12:00:00', 0, 'server');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating, source)
      VALUES (2, 1, '2026-01-01 12:00:00', 0, 'server');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating, source)
      VALUES (3, 2, '2026-01-02 12:00:00', 9, 'server');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating, source)
      VALUES (4, 999, '2026-01-03 12:00:00', 2, 'server');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating, source)
      VALUES (5, 1, 'not-a-date', 2, 'server');

    INSERT INTO study_sessions (id, course_id, started_at, duration_min, kind)
      VALUES (1, 1, '2026-01-01 09:00:00', 25, 'review');
    INSERT INTO study_sessions (id, course_id, started_at, duration_min, kind)
      VALUES (2, 1, '2026-01-02 09:00:00', 50, 'cram');

    INSERT INTO tags (flashcard_id, tag) VALUES (1, '#math');
    INSERT INTO tags (flashcard_id, tag) VALUES (1, 'math');
    INSERT INTO tags (flashcard_id, tag) VALUES (2, 'review');

    INSERT INTO media (flashcard_id, side, data_url) VALUES (1, 'front', '${PNG_DATA_URL}');
    INSERT INTO media (flashcard_id, side, data_url) VALUES (1, 'back', 'https://example.test/back.png');
    INSERT INTO media (flashcard_id, side, data_url) VALUES (2, 'front', '${PNG_DATA_URL}');
    INSERT INTO media (flashcard_id, side, data_url) VALUES (999, 'front', '${PNG_DATA_URL}');
  `);
  db.close();
  return file;
}

function sha256(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

describe('StudyFlash read-only reader', () => {
  it('maps decks, cards, tags, media and review history with anomaly reporting', () => {
    const file = createAnomalyFixture();
    const before = sha256(file);
    const result = readStudyFlashSource(file);

    expect(sha256(file)).toBe(before);

    expect(result.counts).toMatchObject({
      years: 1,
      semesters: 2,
      courses: 1,
      topics: 2,
      cards: 7,
      reviews: 5,
      sessions: 2,
      tags: 3,
      media: 4,
    });
    expect(result.mapped).toMatchObject({
      years: 1,
      semesters: 1,
      courses: 1,
      topics: 1,
      cards: 4,
      reviews: 2,
      sessions: 2,
      tags: 2,
      media: 2,
    });

    expect(result.nodes.map((node) => node.id)).toEqual([
      'sf-year-1',
      'sf-semester-1',
      'sf-course-1',
      'sf-topic-1',
    ]);
    expect(result.nodes.find((node) => node.id === 'sf-topic-1')?.legacyJson).toBe(
      JSON.stringify({ notes_link: 'notes://algorithms', deck_color: 'blue' }),
    );

    const card = result.cards.find((item) => item.id === 'sf-card-1');
    expect(card).toMatchObject({
      topicId: 'sf-topic-1',
      front: 'What is 2 + 2?',
      back: '4',
      easeFactor: 2.5,
      intervalDays: 6,
      repetitions: 2,
      lapses: 2,
      dueAt: Date.UTC(2026, 0, 1),
      frontImageDataUrl: PNG_DATA_URL,
      tags: ['math'],
    });
    expect(JSON.parse(card?.legacyJson ?? '{}')).toEqual({
      custom_flag: 'keep-me',
    });

    const odd = result.cards.find((item) => item.id === 'sf-card-4');
    expect(odd?.front).toBe('BOM question');
    expect(odd?.back).toBe('\uFFFDgarble');

    expect(result.reviewLog.map((entry) => entry.id)).toEqual(['sf-review-1', 'sf-review-2']);
    expect(result.reviewLog[0]?.rating).toBe(0);
    expect(JSON.parse(result.reviewLog[0]?.legacyJson ?? '{}')).toEqual({ source: 'server' });
    expect(result.legacySessions).toHaveLength(2);

    expect(result.unknownColumns).toEqual({
      topics: ['deck_color'],
      flashcards: ['custom_flag'],
      review_logs: ['source'],
    });

    expect(result.duplicates).toEqual(
      expect.arrayContaining([
        { table: 'flashcards', key: expect.any(String), count: 2 },
        { table: 'review_logs', key: expect.any(String), count: 2 },
      ]),
    );

    const kinds = result.anomalies.map((anomaly) => anomaly.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        'orphan',
        'missing-field',
        'odd-encoding',
        'invalid-number',
        'invalid-date',
        'invalid-rating',
        'unsupported-media',
      ]),
    );
    expect(result.canImport).toBe(true);
    expect(result.sampleCardIds).toHaveLength(4);
  });

  it('reports a missing required table without throwing', () => {
    const { file, db } = tempDb();
    db.exec('CREATE TABLE years (id INTEGER PRIMARY KEY, label TEXT NOT NULL)');
    db.exec("INSERT INTO years (id, label) VALUES (1, 'Only a year')");
    db.close();

    const result = readStudyFlashSource(file);
    expect(result.canImport).toBe(true);
    expect(result.anomalies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'flashcards', kind: 'missing-table' }),
        expect.objectContaining({ table: 'review_logs', kind: 'missing-table' }),
      ]),
    );
  });

  it('caps anomalies at the contract limit and flags the overflow', () => {
    const { file, db } = tempDb();
    db.exec(LEGACY_SCHEMA);
    db.exec(`
      INSERT INTO years (id, label) VALUES (1, '100 Level');
      INSERT INTO semesters (id, year_id, label) VALUES (1, 1, 'Alpha');
      INSERT INTO courses (id, semester_id, name) VALUES (1, 1, 'CSC 101');
      INSERT INTO topics (id, course_id, name) VALUES (1, 1, 'Algorithms');
    `);
    const insert = db.prepare(
      `INSERT INTO flashcards
        (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
        VALUES (?, 1, '', 'answer', 2.5, 0, 0, '2026-01-01 00:00:00', '2026-01-01 00:00:00')`,
    );
    db.exec('BEGIN');
    for (let id = 1; id <= 510; id += 1) insert.run(id);
    db.exec('COMMIT');
    db.close();

    const result = readStudyFlashSource(file);
    expect(result.anomalies).toHaveLength(500);
    expect(result.anomalies.at(-1)).toMatchObject({ kind: 'other' });
    expect(result.anomalies.at(-1)?.detail).toMatch(/omitted after 499 entries/);
  });
});
