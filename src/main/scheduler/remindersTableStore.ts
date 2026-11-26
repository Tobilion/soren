// Reminders table store (Phase 6e, item 2) — the real reminders table in the Soren database.
//
// Uses the shared `SqliteStore` engine. The Reminders App (renderer) reads and writes
// this table over IPC (`scheduler:reminders` / `scheduler:save`) — the KV `reminders.v1`
// blob is no longer a write path (see `importStageAReminders` below).

import { ok, err, type Result } from '@/contract/result';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { StorageService } from '@/contract/services';
import { ReminderItemSchema, RemindersSnapshotSchema, type ReminderItem, type RemindersSnapshot } from '@/services/reminders/reminders.types';

export const REMINDERS_KV_KEY = 'reminders.v1';

const REMINDERS_TABLE_MIGRATION = {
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
} as const;

/**
 * Older databases were created by migration v2 before `lastOccurrenceAt` and
 * `snoozedUntil` existed. Add missing columns in place so the current queries work
 * without destroying user data or renumbering migrations.
 */
function ensureReminderColumns(store: SqliteStore): void {
  const columns = new Set(store.all<{ name: string }>('PRAGMA table_info(reminders)').map((r) => r.name));
  if (columns.size === 0) return; // Fresh DB: migration v2 creates the full table.
  if (!columns.has('lastOccurrenceAt')) store.exec('ALTER TABLE reminders ADD COLUMN lastOccurrenceAt INTEGER');
  if (!columns.has('snoozedUntil')) store.exec('ALTER TABLE reminders ADD COLUMN snoozedUntil INTEGER');
  if (!columns.has('createdAt')) store.exec('ALTER TABLE reminders ADD COLUMN createdAt INTEGER');
}

export function createRemindersTableStore(store: SqliteStore): {
  /** Uncompleted reminders, oldest dueAt first. */
  listPending: () => ReminderItem[];
  /** All reminders (incl. completed). */
  listAll: () => ReminderItem[];
  /** Replace all uncompleted reminders (transactional; never deletes completed rows). */
  saveAll: (items: ReminderItem[]) => void;
} {
  ensureReminderColumns(store);
  store.migrate([REMINDERS_TABLE_MIGRATION]);

  type ReminderRow = {
    id: string;
    title: string;
    dueAt: number;
    snoozedUntil: number | null;
    repeat: string;
    completedAt: number | null;
    firedAt: number | null;
    missed: number;
    lastOccurrenceAt: number | null;
    createdAt: number | null;
    updatedAt: number;
  };

  const toItem = (row: ReminderRow): ReminderItem =>
    ReminderItemSchema.parse({
      id: row.id,
      title: row.title,
      dueAt: row.dueAt,
      snoozedUntil: row.snoozedUntil ?? null,
      repeat: JSON.parse(row.repeat) as ReminderItem['repeat'],
      completedAt: row.completedAt ?? null,
      firedAt: row.firedAt ?? null,
      lastOccurrenceAt: row.lastOccurrenceAt ?? null,
      missed: row.missed === 1,
      createdAt: row.createdAt ?? row.updatedAt,
      updatedAt: row.updatedAt,
    });

  const readAll = (): ReminderItem[] => {
    const rows = store.all<ReminderRow>(
      'SELECT id, title, dueAt, snoozedUntil, repeat, completedAt, firedAt, missed, lastOccurrenceAt, createdAt, updatedAt FROM reminders ORDER BY updatedAt DESC',
    );
    return rows.map(toItem);
  };

  /**
   * A renderer snapshot loaded before the main scheduler fired an occurrence can be
   * saved back with stale fired fields. Preserve the already-fired state when the
   * incoming item targets the same occurrence (same dueAt and snooze), so the
   * scheduler never fires the same occurrence twice.
   */
  const preserveFiredState = (incoming: ReminderItem, previous: ReminderItem | undefined): ReminderItem => {
    if (!previous || previous.lastOccurrenceAt === null) return incoming;
    const sameOccurrence =
      previous.dueAt === incoming.dueAt &&
      (previous.snoozedUntil ?? null) === (incoming.snoozedUntil ?? null);
    if (!sameOccurrence || incoming.lastOccurrenceAt === previous.lastOccurrenceAt) return incoming;
    return {
      ...incoming,
      firedAt: previous.firedAt,
      lastOccurrenceAt: previous.lastOccurrenceAt,
      missed: previous.missed,
    };
  };

  return {
    listPending(): ReminderItem[] {
      const rows = store.all<ReminderRow>(
        'SELECT id, title, dueAt, snoozedUntil, repeat, completedAt, firedAt, missed, lastOccurrenceAt, createdAt, updatedAt FROM reminders WHERE completedAt IS NULL ORDER BY dueAt ASC, id ASC',
      );
      return rows.map(toItem);
    },
    listAll: readAll,

    saveAll(items: ReminderItem[]): void {
      const valid = items.map((item) => ReminderItemSchema.parse(item));
      const previous = new Map(readAll().map((item) => [item.id, item]));
      store.exec('BEGIN IMMEDIATE');
      try {
        store.run('DELETE FROM reminders WHERE completedAt IS NULL');
        for (const incoming of valid) {
          const item = preserveFiredState(incoming, previous.get(incoming.id));
          store.run(
            'INSERT OR REPLACE INTO reminders (id, title, dueAt, snoozedUntil, repeat, completedAt, firedAt, missed, lastOccurrenceAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
              item.id,
              item.title,
              item.dueAt,
              item.snoozedUntil ?? null,
              JSON.stringify(item.repeat ?? 'none'),
              item.completedAt ?? null,
              item.firedAt ?? null,
              item.missed ? 1 : 0,
              item.lastOccurrenceAt ?? null,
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

/**
 * Import Stage A (browser prototype) `reminders.v1` into the real table (Phase 6e, item 2).
 * Returns ok(true) when the snapshot was imported, ok(false) when it was already imported
 * (idempotent on duplicate imports: the table is keyed by reminder id).
 */
export async function importStageAReminders(
  storage: StorageService,
  table: RemindersTableStore,
): Promise<Result<boolean>> {
  const res = await storage.get(REMINDERS_KV_KEY);
  if (!res.ok) return res;
  if (res.value === null) return ok(false);
  const parsed = RemindersSnapshotSchema.safeParse(res.value);
  if (!parsed.success) {
    return err({
      code: 'INVALID',
      message: `Stage A ${REMINDERS_KV_KEY} is not a valid reminders snapshot.`,
      retryable: false,
    });
  }
  const snapshot: RemindersSnapshot = parsed.data;
  const existing = new Set(table.listAll().map((item) => item.id));
  const newItems = snapshot.reminders.filter((item) => !existing.has(item.id));
  if (newItems.length > 0) {
    table.saveAll([...table.listAll(), ...newItems]);
  }
  return ok(true);
}

export type RemindersTableStore = ReturnType<typeof createRemindersTableStore>;
