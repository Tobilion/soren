// Tests for the reminders table store (Phase 6e).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '@/main/storage/electronStorage';
import { createRemindersTableStore, importStageAReminders, type RemindersTableStore } from '../remindersTableStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-reminders-table-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));
const storage = createElectronStorage(store);
const table: RemindersTableStore = createRemindersTableStore(store);

const base = { dueAt: 1_700_000_000_000, createdAt: 1_699_999_000_000, updatedAt: 1_700_000_000_000 };

function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return { id, title: `Reminder ${id}`, ...base, ...overrides } as ReminderItem;
}

async function seedStageA(items: ReminderItem[]): Promise<void> {
  await storage.set('reminders.v1', { version: 1, reminders: items });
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

  it('saveAll preserves fired state when a stale renderer snapshot re-saves the same occurrence', () => {
    const dueAt = 1_700_000_000_000;
    table.saveAll([makeItem('stale-fire', { dueAt })]);
    // Main scheduler fires the occurrence.
    table.saveAll([
      makeItem('stale-fire', { dueAt, firedAt: dueAt + 5, lastOccurrenceAt: dueAt, missed: true, updatedAt: dueAt + 5 }),
    ]);
    // A renderer snapshot loaded before the fire re-saves the item without fired fields.
    table.saveAll([makeItem('stale-fire', { dueAt })]);

    const saved = table.listPending().find((i) => i.id === 'stale-fire');
    expect(saved?.lastOccurrenceAt).toBe(dueAt);
    expect(saved?.firedAt).toBe(dueAt + 5);
    expect(saved?.missed).toBe(true);
  });

  it('importStageAReminders: imports Stage A snapshot into the table, dedupes on re-import', async () => {
    await seedStageA([makeItem('imported-1'), makeItem('imported-2')]);
    const result = await importStageAReminders(storage, table);
    expect(result.ok).toBe(true);

    const imported = table.listAll().filter((i) => i.id.startsWith('imported-'));
    expect(imported.map((i) => i.id).sort()).toEqual(['imported-1', 'imported-2']);

    // Idempotent: importing again keeps exactly one row per id.
    const again = await importStageAReminders(storage, table);
    expect(again.ok).toBe(true);
    expect(table.listAll().filter((i) => i.id.startsWith('imported-')).map((i) => i.id).sort()).toEqual([
      'imported-1',
      'imported-2',
    ]);
  });

  it('importStageAReminders: returns ok(false) when there is no Stage A snapshot', async () => {
    await storage.set('reminders.v1', null);
    const result = await importStageAReminders(storage, table);
    expect(result.ok && result.value).toBe(false);
  });
});
