// Phase 9d — the same FlashcardsService contract must pass for mock and real.
//
// The real service is exercised through the actual main-process IPC handlers with
// an in-process fake transport, so load/save/import all cross the real contract.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { IpcMain } from 'electron';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createFlashcardsTableStore } from '@/main/flashcards/store';
import { createFlashcardsImportManager } from '@/main/flashcards/importManager';
import { registerFlashcardsIpcHandlers } from '@/main/flashcards/flashcardsIpc';
import { MockStorageService } from '@/services/storage/storage.mock';
import { MockFlashcardsService } from '../flashcards.mock';
import { RealFlashcardsService, type FlashcardsTransport } from '../flashcards.real';
import type { FlashcardsService } from '../flashcards.types';

const dirs: string[] = [];
const stores: SqliteStore[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-fc-contract-'));
  dirs.push(dir);
  return dir;
}

function writeSource(file: string): void {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE years (id INTEGER PRIMARY KEY, label TEXT NOT NULL);
    CREATE TABLE semesters (id INTEGER PRIMARY KEY, year_id INTEGER NOT NULL, label TEXT NOT NULL);
    CREATE TABLE courses (id INTEGER PRIMARY KEY, semester_id INTEGER NOT NULL, name TEXT NOT NULL);
    CREATE TABLE topics (id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL, name TEXT NOT NULL);
    CREATE TABLE flashcards (
      id INTEGER PRIMARY KEY, topic_id INTEGER NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL,
      ease_factor REAL NOT NULL, interval REAL NOT NULL, repetitions INTEGER NOT NULL,
      due_date TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE review_logs (
      id INTEGER PRIMARY KEY, flashcard_id INTEGER NOT NULL, reviewed_at TEXT NOT NULL,
      quality_rating INTEGER NOT NULL
    );
    CREATE TABLE study_sessions (
      id INTEGER PRIMARY KEY, course_id INTEGER, started_at TEXT NOT NULL,
      duration_min INTEGER, kind TEXT
    );
    INSERT INTO years (id, label) VALUES (1, '100 Level');
    INSERT INTO semesters (id, year_id, label) VALUES (1, 1, 'Alpha');
    INSERT INTO courses (id, semester_id, name) VALUES (1, 1, 'CSC 101');
    INSERT INTO topics (id, course_id, name) VALUES (1, 1, 'Algorithms');
    INSERT INTO flashcards
      (id, topic_id, question, answer, ease_factor, interval, repetitions, due_date, created_at)
      VALUES (1, 1, 'What is 2 + 2?', '4', 2.5, 6, 2, '2026-01-15 12:00:00', '2026-01-01 09:00:00');
    INSERT INTO review_logs (id, flashcard_id, reviewed_at, quality_rating)
      VALUES (1, 1, '2026-01-10 10:00:00', 2);
    INSERT INTO study_sessions (id, course_id, started_at, duration_min, kind)
      VALUES (1, 1, '2026-01-10 09:00:00', 25, 'review');
  `);
  db.close();
}

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();

  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function createRealService(): { service: RealFlashcardsService; source: string } {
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
  });
  const fake = new FakeIpcMain();
  registerFlashcardsIpcHandlers(table, manager, {
    ipcMain: fake as unknown as IpcMain,
    pickFile: async () => source,
  });
  const transport: FlashcardsTransport = {
    async invoke<T>(channel: string, input: unknown): Promise<T> {
      const handler = fake.handlers.get(channel);
      if (!handler) throw new Error(`No handler registered for ${channel}`);
      return (await handler({}, input)) as T;
    },
  };
  return { service: new RealFlashcardsService(transport), source };
}

async function assertCoreContract(service: FlashcardsService): Promise<void> {
  const loaded = await service.loadAll();
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) return;
  expect(loaded.value.version).toBe(1);

  const changed = {
    ...loaded.value,
    settings: { ...loaded.value.settings, leechThreshold: 8, fuzzEnabled: true },
  };
  expect((await service.saveAll(changed)).ok).toBe(true);
  const reloaded = await service.loadAll();
  expect(reloaded.ok).toBe(true);
  if (reloaded.ok) {
    expect(reloaded.value.settings).toEqual({ leechThreshold: 8, fuzzEnabled: true });
  }

  const picked = await service.pickStudyFlashImport();
  expect(picked.ok).toBe(true);
  const canceled = await service.cancelStudyFlashImport('no-such-token');
  expect(canceled.ok).toBe(true);
  if (canceled.ok) expect(canceled.value).toBe(false);
}

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('FlashcardsService contract (Phase 9d)', () => {
  it('passes with MockFlashcardsService', async () => {
    const storage = new MockStorageService();
    const service = new MockFlashcardsService(() => storage);
    await assertCoreContract(service);
    const picked = await service.pickStudyFlashImport();
    expect(picked).toEqual({ ok: true, value: null });
    const confirmed = await service.confirmStudyFlashImport('mock');
    expect(confirmed.ok).toBe(false);
  });

  it('passes with RealFlashcardsService', async () => {
    const { service } = createRealService();
    await assertCoreContract(service);

    const picked = await service.pickStudyFlashImport();
    expect(picked.ok).toBe(true);
    if (!picked.ok || !picked.value) return;
    expect(picked.value.canImport).toBe(true);

    const first = await service.confirmStudyFlashImport(picked.value.token);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value.inserted).toMatchObject({ cards: 1, reviews: 1, sessions: 1 });

    const secondPick = await service.pickStudyFlashImport();
    expect(secondPick.ok).toBe(true);
    if (!secondPick.ok || !secondPick.value) return;
    const second = await service.confirmStudyFlashImport(secondPick.value.token);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value.inserted.cards).toBe(0);
    expect(second.value.verification.countsMatch).toBe(true);
  });
});
