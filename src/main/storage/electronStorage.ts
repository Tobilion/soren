// Soren — StorageService over SQLite (node:sqlite, verified in Electron 45.4.1).
//
// Semantics match MockStorageService (docs/MODULE_CONTRACT.md):
//   - values are JSON strings in `storage_kv(key TEXT PRIMARY KEY, value TEXT, updatedAt INTEGER)`
//   - get(): ok(value) | ok(null) | err INVALID when the stored JSON is corrupt
//   - set(): upsert; values must be JSON-serializable (undefined/functions/BigInt -> err INVALID)
//   - remove(): delete one key; keys(prefix)/clear(prefix) match by literal prefix
//   - unexpected database errors -> err UNKNOWN

import { SqliteStore } from '@/core/storage/sqliteStore';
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

  return {
    async get<T>(key: string): Promise<Result<T | null>> {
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
      const json = serialize(value);
      if (!json.ok) return json;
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
      try {
        store.run('DELETE FROM storage_kv WHERE key = ?', [key]);
        return ok(undefined);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },

    async keys(prefix?: string): Promise<Result<string[]>> {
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
      try {
        if (prefix === undefined) {
          store.run('DELETE FROM storage_kv');
        } else {
          store.run('DELETE FROM storage_kv WHERE substr(key, 1, length(?)) = ?', [prefix, prefix]);
        }
        return ok(undefined);
      } catch (error) {
        return err({ code: 'UNKNOWN', message: (error as Error).message, retryable: true });
      }
    },
  };
}
