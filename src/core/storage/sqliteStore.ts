// SqliteStore — node:sqlite wrapper (Soren Stage B, Phase 6c).
//
// Runs in the Electron main process today; utility processes will use the same
// wrapper once the engines are supervised (6g). Design constraints:
//  - WAL + busy_timeout so a second reader (engine process) does not fail writes.
//  - PRAGMA user_version drives migrations; every migration is preceded by a
//    synchronous backup and runs inside a transaction, so a failed migration
//    leaves both the data and the recorded version untouched.
//  - integrity_check on open; a corrupt file fails fast instead of surfacing
//    errors later during normal use.

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
export interface StoreMigration {
  /** Monotonically increasing version; applied in ascending order. */
  version: number;
  /** Human-readable name, used in logs and backup file names. */
  name: string;
  /** SQL executed as one transaction. Must not contain BEGIN/COMMIT. */
  sql: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Values SQLite can bind to a statement parameter. */
type SqlValue = string | number | bigint | null | Uint8Array;

export class SqliteStore {
  readonly file: string;
  private db: DatabaseSync | null;
  private closed = false;
  private uncleanMarker: string;
  private uncleanFlag = false;

  /** Path of the unclean-shutdown marker file for a database file. */
  static uncleanMarkerPath(file: string): string {
    return `${file}.unclean`;
  }

  private constructor(file: string) {
    this.file = file;
    this.uncleanMarker = SqliteStore.uncleanMarkerPath(file);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
  }

  /** True when the previous process exited without calling `close()` (for Settings-driven full integrity checks). */
  get hadUncleanShutdown(): boolean {
    return this.uncleanFlag;
  }

  private touchUncleanMarker(): void {
    try {
      fs.writeFileSync(this.uncleanMarker, String(Date.now()));
    } catch {
      // Marker failure must not break open.
    }
  }

  static open(file: string): SqliteStore {
    const store = new SqliteStore(file);
    try {
      store.exec('PRAGMA journal_mode = WAL');
      store.exec('PRAGMA busy_timeout = 5000');
      store.exec('PRAGMA foreign_keys = ON');
      // Fast check on every launch; full `integrity_check` runs when the previous
      // process exited uncleanly or on demand from Settings (see `storage:integrity`).
      const quick = store.handle().prepare('PRAGMA quick_check').get() as
        | { quick_check?: string }
        | undefined;
      if ((quick?.quick_check ?? '').toLowerCase() !== 'ok') {
        throw new Error(`SQLITE_CORRUPT: quick_check=${quick?.quick_check ?? 'unknown'}`);
      }
      const unclean = fs.existsSync(store.uncleanMarker);
      store.touchUncleanMarker();
      store.uncleanFlag = unclean;
      if (unclean) {
        const integrity = store.integrityCheck();
        if (integrity !== 'ok') {
          throw new Error(`SQLITE_CORRUPT: integrity_check=${integrity}`);
        }
      }
      return store;
    } catch (error) {
      store.close();
      throw new Error(`Failed to open SQLite database ${file}: ${(error as Error).message}`, {
        cause: error,
      });
    }
  }
  private handle(): DatabaseSync {
    if (!this.db || this.closed) throw new Error(`SQLite database is closed: ${this.file}`);
    return this.db;
  }

  /**
   * Write a consistent copy of the database to `dest` (`VACUUM INTO`).
   *
   * `DatabaseSync.backup()` is asynchronous, so it cannot guarantee that a copy is
   * complete before a migration starts. `VACUUM INTO` is synchronous and produces a
   * clean, non-WAL copy — safe even while a second connection (e.g. an engine
   * process) is writing.
   */
  backup(dest: string): void {
    const db = this.handle();
    if (fs.existsSync(dest)) fs.rmSync(dest);
    db.prepare('VACUUM INTO ?').run(dest);
  }

  /**
   * Delete all but the newest `keep` `.migrate-v*.bak` files (newest first by
   * version). Migration backups are small; this keeps the data dir tidy.
   */
  static pruneMigrationBackups(databaseFile: string, keep = 3): string[] {
    const dir = path.dirname(databaseFile);
    const prefix = path.basename(databaseFile);
    let entries: string[];
    try {
      entries = fs
        .readdirSync(dir)
        .filter((name) => {
          const match = new RegExp(`^${escapeRegExp(prefix)}\\.migrate-v(\\d+)\\.bak$`).exec(name);
          return match !== null;
        })
        .map((name) => ({ name, version: Number(/migrate-v(\d+)\.bak$/.exec(name)?.[1] ?? 0) }))
        .sort((a, b) => b.version - a.version)
        .map((entry) => entry.name);
    } catch {
      return [];
    }
    const pruned = entries.slice(keep).map((name) => path.join(dir, name));
    for (const file of pruned) fs.rmSync(file, { force: true });
    return pruned;
  }

  integrityCheck(): string {
    const row = this.handle().prepare('PRAGMA integrity_check').get() as
      | { integrity_check?: string }
      | undefined;
    return (row?.integrity_check ?? 'unknown').toString();
  }

  /**
   * Non-throwing validity check for a database file. Uses `quick_check` (fast; full
   * `integrity_check` on demand from Settings — `SqliteStore.open` runs the full
   * check at startup). Returns false for missing, unreadable or corrupt files.
   */
  static isValidDatabaseFile(file: string): boolean {
    let db: DatabaseSync;
    try {
      db = new DatabaseSync(file);
    } catch {
      return false;
    }
    try {
      const row = db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
      return (row?.quick_check ?? '').trim().toLowerCase() === 'ok';
    } catch {
      return false;
    } finally {
      try {
        db.close();
      } catch {
        // Ignore close errors; the validity answer is already known.
      }
    }
  }

  version(): number {
    const row = this.handle().prepare('PRAGMA user_version').get() as
      | { user_version?: number }
      | undefined;
    return row?.user_version ?? 0;
  }

  private setVersion(version: number): void {
    if (!Number.isInteger(version) || version < 1) {
      throw new Error(`Invalid migration version: ${version}`);
    }
    // PRAGMA does not accept bound parameters; the value is validated above.
    this.handle().prepare(`PRAGMA user_version = ${version}`).run();
  }

  /** Apply migrations above the current user_version, in ascending order. */
  migrate(migrations: StoreMigration[]): void {
    const ordered = [...migrations].sort((a, b) => a.version - b.version);
    const seen = new Set<number>();
    for (const migration of ordered) {
      if (!Number.isInteger(migration.version) || migration.version < 1) {
        throw new Error(`Invalid migration version for '${migration.name}': ${migration.version}`);
      }
      if (seen.has(migration.version)) {
        throw new Error(`Duplicate migration version: ${migration.version}`);
      }
      seen.add(migration.version);
    }
    let previous = this.version();
    for (const migration of ordered) {
      if (migration.version <= previous) continue;
      this.backup(`${this.file}.migrate-v${migration.version}.bak`);
      try {
        this.exec('BEGIN IMMEDIATE');
        this.exec(migration.sql);
        this.setVersion(migration.version);
        this.exec('COMMIT');
      } catch (error) {
        try {
          this.exec('ROLLBACK');
        } catch {
          // The transaction may already be rolled back by SQLite; the original
          // migration error is the one worth reporting.
        }
        throw new Error(
          `Migration v${migration.version} (${migration.name}) failed: ${(error as Error).message}`,
          { cause: error },
        );
      }
      previous = migration.version;
    }
    // Keep only the newest migration backups.
    SqliteStore.pruneMigrationBackups(this.file);
  }

  exec(sql: string): void {
    this.handle().exec(sql);
  }

  run(
    sql: string,
    params: readonly SqlValue[] = [],
  ): { changes: number; lastInsertRowid: number | null } {
    const statement = this.handle().prepare(sql);
    const info = statement.run(...params) as { changes: number; lastInsertRowid: number | null };
    return info;
  }

  /** Prepared statement for repeated inserts inside an explicit transaction. */
  prepare(sql: string) {
    return this.handle().prepare(sql);
  }

  all<T = unknown>(sql: string, params: readonly SqlValue[] = []): T[] {
    return this.handle().prepare(sql).all(...params) as T[];
  }

  get<T = unknown>(sql: string, params: readonly SqlValue[] = []): T | undefined {
    return this.handle().prepare(sql).get(...params) as T | undefined;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.db?.close();
    this.db = null;
    // Clean exit — the next open should not run the full integrity check.
    fs.rmSync(this.uncleanMarker, { force: true });
  }
}
