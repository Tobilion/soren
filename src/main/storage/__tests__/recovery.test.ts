// Tests for corrupt-database recovery (Phase 6c fix).

import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import {
  collectValidMigrationBackups,
  moveCorruptFilesAside,
  restoreMovedAside,
} from '../recovery';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-recovery-'));

beforeEach(() => {
  // Clean stray files between tests.
  for (const name of fs.readdirSync(dir)) {
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
});

describe('recovery (corrupt database, Phase 6c fix)', () => {
  it('moves corrupt db + wal + shm aside with a timestamped suffix and keeps them', () => {
    const dbFile = path.join(dir, 'soren.db');
    fs.writeFileSync(dbFile, 'garbage-not-sqlite');
    fs.writeFileSync(`${dbFile}-wal`, 'wal-garbage');
    fs.writeFileSync(`${dbFile}-shm`, 'shm-garbage');

    const moved = moveCorruptFilesAside(dbFile);
    expect(moved).toHaveLength(3);
    expect(fs.existsSync(dbFile)).toBe(false);
    expect(fs.existsSync(`${dbFile}-wal`)).toBe(false);
    expect(fs.existsSync(`${dbFile}-shm`)).toBe(false);
    for (const entry of moved) {
      expect(fs.existsSync(entry.target)).toBe(true);
      expect(entry.target.startsWith(`${dbFile}.corrupt-`)).toBe(true);
    }
    // Nothing is deleted: the corrupt files remain on disk.
    expect(moved.filter((m) => fs.existsSync(m.target))).toHaveLength(3);
  });

  it('restoreMovedAside puts the files back when canceling', () => {
    const dbFile = path.join(dir, 'soren.db');
    fs.writeFileSync(dbFile, 'garbage');
    const moved = moveCorruptFilesAside(dbFile);
    expect(moved).toHaveLength(1);
    restoreMovedAside(moved);
    expect(fs.readFileSync(dbFile, 'utf8')).toBe('garbage');
  });

  it('collectValidMigrationBackups returns newest first and skips invalid files', () => {
    const dbFile = path.join(dir, 'mig.db');
    const store = SqliteStore.open(dbFile);
    try {
      store.migrate([
        { version: 1, name: 'v1', sql: 'CREATE TABLE IF NOT EXISTS mig_v1 (id INTEGER PRIMARY KEY)' },
        { version: 2, name: 'v2', sql: 'CREATE TABLE IF NOT EXISTS mig_v2 (id INTEGER PRIMARY KEY)' },
      ]);
      store.backup(`${dbFile}.migrate-v2.bak`);
      store.backup(`${dbFile}.migrate-v1.bak`);
      fs.writeFileSync(`${dbFile}.migrate-v9.bak`, 'junk not a database');
    } finally {
      store.close();
    }

    const backups = collectValidMigrationBackups(dbFile);
    expect(backups.map((b) => b.version)).toEqual([2, 1]);
  });
});
