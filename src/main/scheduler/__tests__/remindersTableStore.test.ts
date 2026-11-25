// Tests for the reminders table store (Phase 6e).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createRemindersTableStore } from '../remindersTableStore';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-reminders-table-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));
const table = createRemindersTableStore(store);

const base = { dueAt: 1_700_000_000_000, createdAt: 1_699_999_000_000, updatedAt: 1_700_000_000_000 };

function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return { id, title: `Reminder ${id}`, ...base, ...overrides } as ReminderItem;
}

describe('RemindersTableStore (Phase 6e)', () => {
  it('listPending returns uncompleted reminders, oldest dueAt first', () => {
    table.saveAll([makeItem('a', { dueAt: 500 }), makeItem('b', { dueAt: 100 }), makeItem('c', { dueAt: 300 })]);
    const pending = table.listPending();
    expect(pending.map((i) => i.id)).toEqual(['b', 'c', 'a']);
  });

  it('saveAll replaces the uncompleted set transactionally', () => {
    table.saveAll([makeItem('old'), makeItem('keep', { completedAt: 1 })]);
    table.saveAll([makeItem('new-1'), makeItem('new-2')]);
    expect(table.listPending().map((i) => i.id).sort()).toEqual(['new-1', 'new-2']);
  });

  it('stores reminder fields round-trip', () => {
    const item = makeItem('rt', { repeat: 'daily', priority: 'high', missed: true });
    table.saveAll([item]);
    const loaded = table.listPending().find((i) => i.id === 'rt');
    expect(loaded).toBeDefined();
    expect(loaded?.repeat).toBe('daily');
    expect(loaded?.missed).toBe(true);
  });

  it('throws on invalid rows (schema enforcement)', () => {
    expect(() =>
      table.saveAll([{ ...makeItem('bad'), title: '' } as unknown as ReminderItem]),
    ).toThrow();
  });
});
