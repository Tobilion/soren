// Single-source-of-truth proof (Phase 6e, item 2).
//
// Two renderer instances (as if two windows were open) share the main-process
// reminders table through the same IPC surface the preload exposes. Only the main
// scheduler fires notifications, and an occurrence that already fired is never
// fired again — not by a stale renderer save, and not after a restart.

import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { MockRemindersService, type RemindersTableClient } from '@/services/reminders/reminders.mock';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createRemindersTableStore } from '../remindersTableStore';
import { startReminderScheduler } from '../reminderScheduler';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-reminders-single-source-'));
const dbFile = path.join(dir, 'soren.db');
let store = SqliteStore.open(dbFile);
let table = createRemindersTableStore(store);

const base = { createdAt: 1_699_999_000_000, updatedAt: 1_700_000_000_000 };
function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return {
    id,
    title: `Reminder ${id}`,
    dueAt: Date.now(),
    repeat: 'none',
    priority: 'medium',
    completedAt: null,
    snoozedUntil: null,
    firedAt: null,
    lastOccurrenceAt: null,
    missed: false,
    notifyBrowser: false,
    action: { type: 'none' },
    ...base,
    ...overrides,
  } as ReminderItem;
}

/** The IPC surface each renderer window sees (same table, same main process). */
function tableClient(): RemindersTableClient {
  return {
    getReminders: async () => table.listAll(),
    saveReminders: async (items) => {
      table.saveAll(items);
    },
  };
}

describe('reminders single source of truth (Phase 6e item 2)', () => {
  it('two windows see the same table; the main scheduler fires an occurrence exactly once', async () => {
    vi.useFakeTimers();
    try {
      table.saveAll([makeItem('shared', { dueAt: Date.now() + 500 })]);

      const windowA = new MockRemindersService(tableClient());
      const windowB = new MockRemindersService(tableClient());
      const [a, b] = await Promise.all([windowA.loadAll(), windowB.loadAll()]);
      expect(a.ok && a.value.reminders.map((r) => r.id)).toEqual(['shared']);
      expect(b.ok && b.value.reminders.map((r) => r.id)).toEqual(['shared']);

      const fired: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => fired.push(item.id),
      });

      vi.advanceTimersByTime(1_000);
      expect(fired.filter((id) => id === 'shared')).toHaveLength(1);

      // Both windows now save the stale snapshots they loaded before the fire.
      const stale = { version: 1 as const, reminders: a.ok ? a.value.reminders : [] };
      await windowA.saveAll(stale);
      await windowB.saveAll(stale);

      // The fired occurrence is preserved, so another tick cannot fire it again.
      scheduler.tickNow();
      vi.advanceTimersByTime(60_000);
      expect(fired.filter((id) => id === 'shared')).toHaveLength(1);
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not fire an already-fired occurrence again after a restart', async () => {
    vi.useFakeTimers();
    try {
      table.saveAll([makeItem('restart', { dueAt: Date.now() + 200 })]);
      const first: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => first.push(item.id),
      });
      vi.advanceTimersByTime(1_000);
      expect(first.filter((id) => id === 'restart')).toHaveLength(1);
      scheduler.stop();

      // Restart: close and reopen the database, then start a new scheduler.
      store.close();
      store = SqliteStore.open(dbFile);
      table = createRemindersTableStore(store);

      const second: string[] = [];
      const restarted = startReminderScheduler(store, {
        table,
        sendNotification: (item) => second.push(item.id),
      });
      restarted.tickNow();
      vi.advanceTimersByTime(60_000);
      expect(second.filter((id) => id === 'restart')).toHaveLength(0);
      restarted.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
