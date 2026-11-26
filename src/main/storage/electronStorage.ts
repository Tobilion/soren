// Soren — StorageService over SQLite (node:sqlite, verified in Electron 45.4.1).
//
// Semantics match MockStorageService (docs/MODULE_CONTRACT.md):
//   - values are JSON strings in `storage_kv(key TEXT PRIMARY KEY, value TEXT, updatedAt INTEGER)`
//   - get(): ok(value) | ok(null) | err INVALID when the stored JSON is corrupt
//   - set(): upsert; rejects non-JSON values and oversize values (see src/core/storage/keys.ts)
//   - keys(prefix)/clear(prefix): literal prefix match, clear() requires a prefix
//   - unexpected database errors -> err UNKNOWN

import { SqliteStore } from '@/core/storage/sqliteStore';
import { storageKeyViolation, storageValueViolation } from '@/core/storage/keys';
import { ok, err, type Result } from '@/contract/result';
import type { StorageService } from '@/contract/services';

export function createElectronStorage(store: SqliteStore): StorageService {
  store.migrate([
    {
      version: 1,
      name: 'create-storage-kv',
      sql: `CREATE TABLE IF NOT EXISTS storage_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updatedAt INTEGER NOT NULL
      )`,
    },
    {
      version: 2,
      name: 'create-reminders-table',
      sql: `CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        dueAt INTEGER NOT NULL,
        snoozedUntil INTEGER,
        repeat TEXT NOT NULL DEFAULT 'none',
        completedAt INTEGER,
        firedAt INTEGER,
        missed INTEGER NOT NULL DEFAULT 0,
        createdAt INTEGER,
        lastOccurrenceAt INTEGER,
        updatedAt INTEGER NOT NULL
      )`,
    },
  ]);

  const serialize = (value: unknown): Result<string> => {
    try {
      const json = JSON.stringify(value);
      if (json === undefined) {
        return err({
          code: 'INVALID',
          message: 'Value is not JSON-serializable',
          retryable: false,
        });
      }
      return ok(json);
    } catch (error) {
      return err({ code: 'INVALID', message: (error as Error).message, retryable: false });
    }
  };

  const parse = <T>(value: string | null): Result<T | null> => {
    if (value === null) return ok(null);
    try {
      return ok(JSON.parse(value) as T);
    } catch {
      return err({
        code: 'INVALID',
        message: 'Stored value is not valid JSON',
        retryable: false,
      });
    }
  };

  const keyViolation = (key: string): Result<never> | null => {
    const violation = storageKeyViolation(key);
    return violation ? err({ code: 'INVALID', message: violation, retryable: false }) : null;
  };

  return {
    async get<T>(key: string): Promise<Result<T | null>> {
      const violation = keyViolation(key);
      if (violation) return violation;
      try {
        const row = store.get<{ value: string }>('SELECT value FROM storage_kv WHERE key = ?', [
          key,
        ]);
        return parse<T>(row?.value ?? null);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },

    async set<T>(key: string, value: T): Promise<Result<void>> {
      const violation = keyViolation(key);
      if (violation) return violation;
      const json = serialize(value);
      if (!json.ok) return json;
      const sizeViolation = storageValueViolation(json.value);
      if (sizeViolation) {
        return err({ code: 'INVALID', message: sizeViolation, retryable: false });
      }
      try {
        store.run(
          'INSERT INTO storage_kv (key, value, updatedAt) VALUES (?, ?, ?) ' +
            'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
          [key, json.value, Date.now()],
        );
        return ok(undefined);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },

    async remove(key: string): Promise<Result<void>> {
      const violation = keyViolation(key);
      if (violation) return violation;
      try {
        store.run('DELETE FROM storage_kv WHERE key = ?', [key]);
        return ok(undefined);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },

    async keys(prefix?: string): Promise<Result<string[]>> {
      if (prefix !== undefined) {
        const violation = keyViolation(prefix);
        if (violation) return violation;
      }
      try {
        const rows =
          prefix === undefined
            ? store.all<{ key: string }>('SELECT key FROM storage_kv ORDER BY key')
            : store.all<{ key: string }>(
                'SELECT key FROM storage_kv WHERE substr(key, 1, length(?)) = ? ORDER BY key',
                [prefix, prefix],
              );
        return ok(rows.map((row) => row.key));
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },

    async clear(prefix?: string): Promise<Result<void>> {
      // `clear()` without a prefix is not allowed: it would silently delete every key.
      if (prefix === undefined) {
        return err({
          code: 'INVALID',
          message: 'clear() requires a non-empty allowed prefix',
          retryable: false,
        });
      }
      const violation = keyViolation(prefix);
      if (violation) return violation;
      try {
        store.run('DELETE FROM storage_kv WHERE substr(key, 1, length(?)) = ?', [prefix, prefix]);
        return ok(undefined);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },
  };
}
