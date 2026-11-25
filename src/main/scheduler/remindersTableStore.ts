// Reminders table store (Phase 6e) — the real reminders table in the Soren database.
//
// Uses the shared `SqliteStore` engine. Durable copies of reminders that were
// exported to the KV tier (`reminders.v1`) are written here by the scheduler flow
// later; nothing is stored in two places (see docs/STORAGE.md).

import { SqliteStore } from '@/core/storage/sqliteStore';
import { ReminderItemSchema, type ReminderItem } from '@/services/reminders/reminders.types';

const REMINDERS_TABLE_MIGRATION = {
  version: 2,
  name: 'create-reminders-table',
  sql: `CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    dueAt INTEGER NOT NULL,
    repeat TEXT NOT NULL DEFAULT 'none',
    completedAt INTEGER,
    firedAt INTEGER,
    missed INTEGER NOT NULL DEFAULT 0,
    createdAt INTEGER,
    updatedAt INTEGER NOT NULL
  )`,
} as const;

export function createRemindersTableStore(store: SqliteStore): {
  /** Uncompleted reminders, oldest first. */
  listPending: () => ReminderItem[];
  /** Replace all uncompleted reminders (transactional; never deletes completed rows). */
  saveAll: (items: ReminderItem[]) => void;
} {
  store.migrate([REMINDERS_TABLE_MIGRATION]);

  type ReminderRow = {
    id: string;
    title: string;
    dueAt: number;
    repeat: string;
    completedAt: number | null;
    firedAt: number | null;
    missed: number;
    createdAt: number | null;
    updatedAt: number;
  };

  return {
    listPending(): ReminderItem[] {
      const rows = store.all<ReminderRow>(
        'SELECT id, title, dueAt, repeat, completedAt, firedAt, missed, createdAt, updatedAt FROM reminders WHERE completedAt IS NULL ORDER BY dueAt ASC, id ASC',
      );
      return rows.map((row) =>
        ReminderItemSchema.parse({
          id: row.id,
          title: row.title,
          dueAt: row.dueAt,
          repeat: JSON.parse(row.repeat) as ReminderItem['repeat'],
          completedAt: row.completedAt ?? null,
          firedAt: row.firedAt ?? null,
          missed: row.missed === 1,
          createdAt: row.createdAt ?? row.updatedAt,
          updatedAt: row.updatedAt,
        }),
      );
    },

    saveAll(items: ReminderItem[]): void {
      const valid = items.map((item) => ReminderItemSchema.parse(item));
      store.exec('BEGIN IMMEDIATE');
      try {
        store.run('DELETE FROM reminders WHERE completedAt IS NULL');
        for (const item of valid) {
          store.run(
            'INSERT OR REPLACE INTO reminders (id, title, dueAt, repeat, completedAt, firedAt, missed, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
              item.id,
              item.title,
              item.dueAt,
              JSON.stringify(item.repeat ?? 'none'),
              item.completedAt ?? null,
              item.firedAt ?? null,
              item.missed ? 1 : 0,
              item.createdAt ?? 0,
              item.updatedAt,
            ],
          );
        }
        store.exec('COMMIT');
      } catch (error) {
        try {
          store.exec('ROLLBACK');
        } catch {
          // Transaction already rolled back by SQLite.
        }
        throw new Error(`Failed to save reminders: ${(error as Error).message}`, { cause: error });
      }
    },
  };
}
