import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { IpcMain } from 'electron';
import { SqliteStore } from '@/core/storage/sqliteStore';
import {
  FLASHCARDS_IMPORT_CANCEL,
  FLASHCARDS_IMPORT_CONFIRM,
  FLASHCARDS_IMPORT_PICK,
  FLASHCARDS_LOAD,
  FLASHCARDS_SAVE,
} from '@/contract/flashcardsImport';
import { IPC_SCHEMAS } from '@/contract/ipc';
import { flashcardsManifest } from '@/modules/flashcards/manifest';
import { createFlashcardsTableStore } from './store';
import { createFlashcardsImportManager } from './importManager';
import { registerFlashcardsIpcHandlers } from './flashcardsIpc';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();

  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function makeFakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

function invoke(fake: FakeIpcMain, channel: string, input: unknown): Promise<unknown> {
  const handler = fake.handlers.get(channel);
  if (!handler) throw new Error(`No handler registered for ${channel}`);
  return handler({}, input);
}

const dirs: string[] = [];
const stores: SqliteStore[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-fc-ipc-'));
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

function setup(pickFile?: () => Promise<string | null>) {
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
  const fake = makeFakeIpcMain();
  registerFlashcardsIpcHandlers(table, manager, {
    ipcMain: fake,
    pickFile: pickFile ?? (async () => source),
  });
  return { fake, source, table };
}

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('flashcards IPC (Phase 9c)', () => {
  it('loads an empty snapshot and round-trips a saved one', async () => {
    const { fake } = setup();
    const loaded = (await invoke(fake, FLASHCARDS_LOAD, {})) as {
      ok: boolean;
      value: Record<string, unknown>;
    };
    expect(loaded.ok).toBe(true);

    const snapshot = {
      version: 1,
      nodes: [],
      cards: [],
      reviewLog: [],
      settings: { leechThreshold: 6, fuzzEnabled: true },
    };
    expect(await invoke(fake, FLASHCARDS_SAVE, { snapshot })).toEqual({
      ok: true,
      value: undefined,
    });
    const reloaded = (await invoke(fake, FLASHCARDS_LOAD, {})) as { ok: boolean; value: unknown };
    expect(reloaded).toEqual({ ok: true, value: snapshot });
  });

  it('rejects an invalid snapshot before writing', async () => {
    const { fake } = setup();
    const result = (await invoke(fake, FLASHCARDS_SAVE, {
      snapshot: { version: 2, nodes: [], cards: [], reviewLog: [], settings: {} },
    })) as { ok: boolean; error: { code: string } };
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe('INVALID');
  });

  it('returns null when the picker is canceled', async () => {
    const { fake } = setup(async () => null);
    expect(await invoke(fake, FLASHCARDS_IMPORT_PICK, {})).toEqual({ ok: true, value: null });
  });

  it('reports, imports and verifies, then adds nothing on a second import', async () => {
    const { fake, source, table } = setup();
    const picked = (await invoke(fake, FLASHCARDS_IMPORT_PICK, {})) as {
      ok: boolean;
      value: { token: string; canImport: boolean };
    };
    expect(picked.ok).toBe(true);
    expect(picked.value.canImport).toBe(true);

    const first = (await invoke(fake, FLASHCARDS_IMPORT_CONFIRM, { token: picked.value.token })) as {
      ok: boolean;
      value: { inserted: Record<string, number>; verification: Record<string, boolean> };
    };
    expect(first.ok).toBe(true);
    expect(first.value.inserted).toMatchObject({ cards: 1, reviews: 1, sessions: 1 });
    expect(first.value.verification).toEqual({
      countsMatch: true,
      samplesMatch: true,
      reviewTotalsMatch: true,
      sourceHashUnchanged: true,
    });

    const secondPick = (await invoke(fake, FLASHCARDS_IMPORT_PICK, {})) as {
      value: { token: string };
    };
    const second = (await invoke(fake, FLASHCARDS_IMPORT_CONFIRM, {
      token: secondPick.value.token,
    })) as { value: { inserted: Record<string, number>; skippedExisting: number } };
    expect(second.value.inserted.cards).toBe(0);
    expect(second.value.skippedExisting).toBeGreaterThan(0);
    expect(table.loadAll().cards).toHaveLength(1);
    expect(fs.existsSync(source)).toBe(true);
  });

  it('returns an error result for an expired token', async () => {
    const { fake } = setup();
    const result = (await invoke(fake, FLASHCARDS_IMPORT_CONFIRM, { token: 'missing' })) as {
      ok: boolean;
      error: { message: string };
    };
    expect(result.ok).toBe(false);
    expect(result.error.message).toMatch(/expired/);
  });

  it('rejects wrong token types and oversized tokens at the IPC boundary', async () => {
    const { fake } = setup();
    await expect(invoke(fake, FLASHCARDS_IMPORT_CONFIRM, { token: 42 })).rejects.toThrow(
      /Invalid input/,
    );
    await expect(
      invoke(fake, FLASHCARDS_IMPORT_CONFIRM, { token: 'x'.repeat(129) }),
    ).rejects.toThrow(/Invalid input/);
    await expect(
      invoke(fake, FLASHCARDS_IMPORT_CANCEL, { token: ['x'] }),
    ).rejects.toThrow(/Invalid input/);
    expect(fake.handlers.has('flashcards:not-a-channel')).toBe(false);
  });

  it('declares every permission its IPC channels require in the app manifest', () => {
    const manifestPermissions = new Set(flashcardsManifest.permissions);
    for (const channel of [
      FLASHCARDS_LOAD,
      FLASHCARDS_SAVE,
      FLASHCARDS_IMPORT_PICK,
      FLASHCARDS_IMPORT_CONFIRM,
      FLASHCARDS_IMPORT_CANCEL,
    ]) {
      for (const permission of IPC_SCHEMAS[channel]!.requiredPermissions) {
        expect(manifestPermissions.has(permission)).toBe(true);
      }
    }
  });
});
