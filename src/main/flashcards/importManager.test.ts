import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { reviewCardSM2 } from '@/engines/studyflash/sm2';
import { createFlashcardsTableStore } from './store';
import { createFlashcardsImportManager } from './importManager';

const dirs: string[] = [];
const stores: SqliteStore[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-fc-import-'));
  dirs.push(dir);
  return dir;
}

function writeSource(file: string): void {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE years (id INTEGER PRIMARY KEY, label TEXT NOT NULL);
    CREATE TABLE semesters (id INTEGER PRIMARY KEY, year_id INTEGER NOT NULL REFERENCES years(id), label TEXT NOT NULL);
    CREATE TABLE courses (id INTEGER PRIMARY KEY, semester_id INTEGER NOT NULL REFERENCES semesters(id), name TEXT NOT NULL, code TEXT DEFAULT '');
    CREATE TABLE topics (id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL REFERENCES courses(id), name TEXT NOT NULL, notes_link TEXT);
    CREATE TABLE flashcards (
      id INTEGER PRIMARY KEY, topic_id INTEGER NOT NULL REFERENCES topics(id),
      question TEXT NOT NULL, answer TEXT NOT NULL, ease_factor REAL NOT NULL DEFAULT 2.5,
      interval REAL NOT NULL DEFAULT 0, repetitions INTEGER NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE review_logs (
      id INTEGER PRIMARY KEY, flashcard_id INTEGER NOT NULL REFERENCES flashcards(id),
      reviewed_at TEXT NOT NULL, quality_rating INTEGER NOT NULL
    );
    CREATE TABLE study_sessions (
      id INTEGER PRIMARY KEY, course_id INTEGER REFERENCES courses(id),
      started_at TEXT NOT NULL, duration_min INTEGER, kind TEXT
    );
    INSERT INTO years (id, label) VALUES (1, '100 Level');
    INSERT INTO semesters (id, year_id, label) VALUES (1, 1, 'Alpha');
    INSERT INTO courses (id, semester_id, name, code) VALUES (1, 1, 'CSC 101', 'CSC101');
    INSERT INTO topics (id, course_id, name, notes_link) VALUES (1, 1, 'Algorithms', 'notes://algo');
    INSERT INTO flashcards (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (1, 1, 'What is 2 + 2?', '4', 2.5, 6, 2, '2026-01-15 12:00:00', '2026-01-01 09:00:00');
    INSERT INTO flashcards (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (2, 1, 'What is O(1)?', 'Constant time', 2.3, 1, 1, '2026-01-15 12:00:00', '2026-01-01 09:00:00');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (1, 1, '2026-01-10 10:00:00', 2);
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (2, 1, '2026-01-12 10:00:00', 0);
    INSERT INTO study_sessions (id, course_id, started_at, duration_min, kind)
      VALUES (1, 1, '2026-01-10 09:00:00', 25, 'review');
  `);
  db.close();
}

function sha256(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function setup(now?: () => number) {
  const root = tempDir();
  const source = path.join(root, 'studyflash.db');
  writeSource(source);
  const databaseFile = path.join(root, 'userData', 'storage', 'soren.db');
  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  const store = SqliteStore.open(databaseFile);
  stores.push(store);
  const table = createFlashcardsTableStore(store);
  const manager = createFlashcardsImportManager({
    table,
    store,
    databaseFile,
    tempRoot: path.join(root, 'temp'),
    ...(now ? { now } : {}),
  });
  return { root, source, databaseFile, store, table, manager };
}

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('StudyFlash import manager', () => {
  it('imports a reviewed copy, verifies it, and never modifies the original', () => {
    const { source, table, manager } = setup();
    const sourceHash = sha256(source);

    const report = manager.pick(source);
    expect(report.counts).toMatchObject({ years: 1, semesters: 1, courses: 1, topics: 1, cards: 2, reviews: 2, sessions: 1 });
    expect(report.mapped).toMatchObject({ years: 1, semesters: 1, courses: 1, topics: 1, cards: 2, reviews: 2, sessions: 1 });
    expect(report.sourceHash.db).toBe(sourceHash);
    expect(report.canImport).toBe(true);

    const result = manager.confirm(report.token);
    expect(result.inserted).toMatchObject({ years: 1, semesters: 1, courses: 1, topics: 1, cards: 2, reviews: 2, sessions: 1 });
    expect(result.skippedExisting).toBe(0);
    expect(result.verification).toEqual({
      countsMatch: true,
      samplesMatch: true,
      reviewTotalsMatch: true,
      sourceHashUnchanged: true,
    });
    expect(result.backupPath).toContain('backups');
    expect(fs.existsSync(result.backupPath)).toBe(true);
    expect(sha256(source)).toBe(sourceHash);
    expect(table.loadAll().cards).toHaveLength(2);
    expect(table.countLegacySessions()).toBe(1);
  });

  it('preserves imported ease, interval and due date until a review is saved', () => {
    const { source, table, manager } = setup();
    const report = manager.pick(source);
    manager.confirm(report.token);

    const imported = table.loadAll().cards;
    const first = imported.find((card) => card.id === 'sf-card-1');
    const second = imported.find((card) => card.id === 'sf-card-2');
    if (!first || !second) throw new Error('Expected both imported cards.');

    expect(first).toMatchObject({
      easeFactor: 2.5,
      intervalDays: 6,
      repetitions: 2,
      dueAt: Date.UTC(2026, 0, 15, 12, 0, 0),
    });
    expect(second).toMatchObject({
      easeFactor: 2.3,
      intervalDays: 1,
      repetitions: 1,
      dueAt: Date.UTC(2026, 0, 15, 12, 0, 0),
    });

    // The shared scheduler is pure: computing a rating does not mutate the imported row.
    const beforeReview = structuredClone(first);
    reviewCardSM2(first, 2, { nowMs: Date.UTC(2026, 1, 1, 12, 0, 0), fuzzEnabled: false });
    expect(table.loadAll().cards.find((card) => card.id === 'sf-card-1')).toEqual(beforeReview);
  });

  it('is idempotent: importing the same reviewed source twice adds nothing', () => {
    const { source, table, manager } = setup();
    const first = manager.pick(source);
    manager.confirm(first.token);

    const second = manager.pick(source);
    const result = manager.confirm(second.token);
    expect(result.inserted).toEqual({
      years: 0,
      semesters: 0,
      courses: 0,
      topics: 0,
      cards: 0,
      reviews: 0,
      sessions: 0,
      tags: 0,
      media: 0,
    });
    expect(result.skippedExisting).toBe(9); // 4 nodes + 2 cards + 2 reviews + 1 session
    expect(table.loadAll().cards).toHaveLength(2);
    expect(table.loadAll().reviewLog).toHaveLength(2);
    expect(table.countLegacySessions()).toBe(1);
  });

  it('refuses to import if the original changed after the dry run', () => {
    const { source, table, manager } = setup();
    const report = manager.pick(source);
    const db = new DatabaseSync(source);
    db.exec("INSERT INTO years (id, label) VALUES (2, '200 Level')");
    db.close();

    expect(() => manager.confirm(report.token)).toThrow(/changed after the dry run/);
    expect(table.loadAll().nodes).toHaveLength(0);
  });

  it('refuses to import if the reviewed copy changed after the report', () => {
    const { root, source, table, manager } = setup();
    const report = manager.pick(source);
    const tempRoot = path.join(root, 'temp');
    const copyDir = fs.readdirSync(tempRoot)[0];
    if (!copyDir) throw new Error('Expected a copied import directory.');
    const copy = path.join(tempRoot, copyDir, 'studyflash.db');
    const db = new DatabaseSync(copy);
    db.exec("UPDATE flashcards SET question = 'Tampered after review' WHERE id = 1");
    db.close();

    expect(() => manager.confirm(report.token)).toThrow(/reviewed copy changed/);
    expect(table.loadAll().cards).toHaveLength(0);
  });

  it('rejects a second confirm for the same reviewed copy', () => {
    const { source, table, manager } = setup();
    const report = manager.pick(source);
    manager.confirm(report.token);
    expect(() => manager.confirm(report.token)).toThrow(/expired/);
    expect(table.loadAll().cards).toHaveLength(2);
  });

  it('expires a pending report after 30 minutes without importing', () => {
    let clock = 1_000;
    const { source, table, manager } = setup(() => clock);
    const report = manager.pick(source);
    clock += 30 * 60 * 1000 + 1;
    expect(() => manager.confirm(report.token)).toThrow(/expired/);
    expect(table.loadAll().cards).toHaveLength(0);
  });

  it('cancels and removes the copied database', () => {
    const { source, manager } = setup();
    const report = manager.pick(source);
    expect(manager.cancel(report.token)).toBe(true);
    expect(manager.cancel(report.token)).toBe(false);
  });
});
