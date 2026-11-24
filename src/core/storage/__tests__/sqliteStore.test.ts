// Tests for SqliteStore (node:sqlite wrapper) — Phase 6c.
// Runs on Node >= 22.5; Electron 45 bundles Node 24.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-sqlite-'));
const dbFile = path.join(dir, 'test.db');

let store: SqliteStore;

beforeAll(() => {
  store = SqliteStore.open(dbFile);
});

afterAll(() => {
  store.close();
});

describe('SqliteStore (Phase 6c)', () => {
  it('creates the db file and reports integrity ok', () => {
    expect(fs.existsSync(dbFile)).toBe(true);
    expect(store.integrityCheck()).toBe('ok');
  });

  it('runs and reads back SQL', () => {
    store.run('CREATE TABLE smoke (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
    store.run('INSERT INTO smoke (name) VALUES (?)', ['alpha']);
    expect(store.get<{ name: string }>('SELECT name FROM smoke WHERE id = 1')?.name).toBe('alpha');
    expect(store.all<{ name: string }>('SELECT name FROM smoke')).toHaveLength(1);
  });

  it('applies pending migrations and records user_version', () => {
    expect(store.version()).toBe(0);
    store.migrate([
      { version: 1, name: 'v1', sql: 'CREATE TABLE IF NOT EXISTS v1_table (id INTEGER PRIMARY KEY)' },
      { version: 2, name: 'v2', sql: 'CREATE TABLE IF NOT EXISTS v2_table (id INTEGER PRIMARY KEY)' },
    ]);
    expect(store.version()).toBe(2);
    const tables = (
      store.all<{ name: string }>('SELECT name FROM sqlite_master WHERE type = ?', ['table'])
    ).map((row) => row.name);
    expect(tables).toContain('v1_table');
    expect(tables).toContain('v2_table');

    // Re-running an applied migration is a no-op.
    store.migrate([{ version: 1, name: 'v1', sql: 'CREATE TABLE v1_table (id INTEGER)' }]);
    expect(store.version()).toBe(2);
  });

  it('writes a backup before each migration', () => {
    store.migrate([
      { version: 3, name: 'v3', sql: 'CREATE TABLE IF NOT EXISTS v3_table (id INTEGER PRIMARY KEY)' },
    ]);
    const backupFile = `${dbFile}.migrate-v3.bak`;
    expect(fs.existsSync(backupFile)).toBe(true);

    const backup = SqliteStore.open(backupFile);
    try {
      expect(backup.version()).toBe(2);
      expect(backup.integrityCheck()).toBe('ok');
    } finally {
      backup.close();
    }
  });

  it('rolls back a failed migration and keeps the previous version', () => {
    const before = store.version();
    expect(() =>
      store.migrate([
        {
          version: before + 1,
          name: 'broken',
          sql: 'CREATE TABLE broken (id INTEGER PRIMARY KEY); THIS IS NOT SQL;',
        },
      ]),
    ).toThrow('Migration v4 (broken) failed');
    expect(store.version()).toBe(before);
    const tables = store.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'broken'",
    );
    expect(tables).toHaveLength(0);
    expect(fs.existsSync(`${dbFile}.migrate-v${before + 1}.bak`)).toBe(true);
  });

  it('rejects duplicate migration versions', () => {
    expect(() =>
      store.migrate([
        { version: 10, name: 'a', sql: 'SELECT 1' },
        { version: 10, name: 'b', sql: 'SELECT 1' },
      ]),
    ).toThrow('Duplicate migration version: 10');
    expect(store.version()).toBe(3);
  });

  it('creates a consistent standalone backup', () => {
    const dest = path.join(dir, 'backup.db');
    store.backup(dest);
    expect(fs.existsSync(dest)).toBe(true);

    const copy = SqliteStore.open(dest);
    try {
      expect(copy.version()).toBe(store.version());
      expect(copy.get<{ name: string }>("SELECT name FROM smoke WHERE name = 'alpha'")?.name).toBe(
        'alpha',
      );
    } finally {
      copy.close();
    }
  });

  it('fails to open a corrupt database', () => {
    const corruptFile = path.join(dir, 'corrupt.db');
    fs.writeFileSync(corruptFile, 'this is not a real sqlite file');
    expect(() => SqliteStore.open(corruptFile)).toThrow(/SQLITE_CORRUPT|not a database/);
  });

  it('rejects operations after close', () => {
    const local = SqliteStore.open(path.join(dir, 'closed.db'));
    local.close();
    expect(() => local.get('SELECT 1')).toThrow('closed');
  });
});
