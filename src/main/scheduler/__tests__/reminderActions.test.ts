// Native toast snooze tests (Phase 6e, item 9).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createRemindersTableStore } from '../remindersTableStore';
import { snoozeReminderInTable } from '../reminderActions';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-toast-snooze-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));
const table = createRemindersTableStore(store);

function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return {
    id,
    title: `Reminder ${id}`,
    dueAt: 1_700_000_000_000,
    repeat: 'none',
    priority: 'medium',
    completedAt: null,
    snoozedUntil: null,
    firedAt: 1_700_000_000_000,
    lastOccurrenceAt: 1_700_000_000_000,
    missed: true,
    notifyBrowser: true,
    action: { type: 'none' },
    createdAt: 1_699_999_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  } as ReminderItem;
}

describe('snoozeReminderInTable (Phase 6e item 9)', () => {
  it('snoozes the fired occurrence by 10 minutes and persists it', () => {
    const now = 1_700_000_060_000;
    table.saveAll([makeItem('snooze-me')]);

    const snoozed = snoozeReminderInTable(table, 'snooze-me', 10, now);
    expect(snoozed).not.toBeNull();
    expect(snoozed?.snoozedUntil).toBe(now + 10 * 60_000);
    expect(snoozed?.lastOccurrenceAt).toBeNull();
    expect(snoozed?.missed).toBe(false);

    const saved = table.listAll().find((item) => item.id === 'snooze-me');
    expect(saved?.snoozedUntil).toBe(now + 10 * 60_000);
  });

  it('returns null for a missing or completed reminder without changing the table', () => {
    table.saveAll([makeItem('completed', { completedAt: 1_700_000_000_000 })]);
    expect(snoozeReminderInTable(table, 'missing', 10, 1_700_000_060_000)).toBeNull();
    expect(snoozeReminderInTable(table, 'completed', 10, 1_700_000_060_000)).toBeNull();
    expect(table.listAll().map((item) => item.id)).toEqual(['completed']);
  });
});
