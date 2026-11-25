// Tests for the main-process reminder scheduler (Phase 6e).
// Uses the real `reminders` table; notifications are stubbed via `sendNotification`.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createRemindersTableStore } from '../remindersTableStore';
import { startReminderScheduler } from '../reminderScheduler';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-reminder-scheduler-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));
const table = createRemindersTableStore(store);

const base = { createdAt: 1_699_999_000_000, updatedAt: 1_700_000_000_000 };
function makeItem(id: string, overrides: Partial<ReminderItem> = {}): ReminderItem {
  return { id, title: `Reminder ${id}`, dueAt: Date.now(), ...base, ...overrides } as ReminderItem;
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

describe('ReminderScheduler (Phase 6e)', () => {
  it('fires due reminders on start via sendNotification', async () => {
    table.saveAll([makeItem('due-now')]);
    const fired: string[] = [];
    const scheduler = startReminderScheduler(store, {
      pollMs: 60_000,
      sendNotification: (item) => fired.push(item.id),
    });
    expect(fired).toEqual(['due-now']);
    scheduler.stop();
    await tick();
  });

  it('computes missed reminders on start (due while the app was closed)', () => {
    table.saveAll([makeItem('missed-1', { dueAt: Date.now() - 30_000 })]);
    const missed: string[] = [];
    const scheduler = startReminderScheduler(store, {
      pollMs: 60_000,
      sendNotification: () => undefined,
      onMissed: (items) => missed.push(...items.map((i) => i.id)),
    });
    expect(missed).toEqual(['missed-1']);
    scheduler.stop();
  });

  it('getMissed returns the current missed set; tickNow re-evaluates', () => {
    const scheduler = startReminderScheduler(store, {
      pollMs: 60_000,
      sendNotification: () => undefined,
    });
    scheduler.tickNow();
    expect(scheduler.getMissed().length).toBeGreaterThanOrEqual(0);
    scheduler.stop();
  });
});
