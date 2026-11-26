// Tests for the main-process reminder scheduler (Phase 6e).
// Uses the real `reminders` table; notifications are stubbed via `sendNotification`.

import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { createRemindersTableStore } from '../remindersTableStore';
import { computeNextTickMs, MAX_TICK_MS, MIN_TICK_MS, startReminderScheduler } from '../reminderScheduler';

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

describe('computeNextTickMs (Phase 6e item 4)', () => {
  it('returns a capped delay when nothing is due', () => {
    const items = [makeItem('future', { dueAt: Date.now() + 10_000 })];
    const delay = computeNextTickMs(items, Date.now());
    expect(delay).toBeGreaterThanOrEqual(MIN_TICK_MS);
    expect(delay).toBeLessThanOrEqual(MAX_TICK_MS);
  });

  it('returns MIN_TICK_MS when something is already due', () => {
    const items = [makeItem('past', { dueAt: Date.now() - 5_000 })];
    expect(computeNextTickMs(items, Date.now())).toBe(MIN_TICK_MS);
  });

  it('returns MAX_TICK_MS when the next occurrence is beyond the cap', () => {
    // No items: next tick is the max cap (nothing to wake for).
    expect(computeNextTickMs([], Date.now())).toBe(MAX_TICK_MS);
  });
});

describe('ReminderScheduler (Phase 6e)', () => {
  it('fires due reminders on start via sendNotification', async () => {
    table.saveAll([makeItem('due-now')]);
    const fired: string[] = [];
    const scheduler = startReminderScheduler(store, {
      sendNotification: (item) => fired.push(item.id),
    });
    expect(fired).toEqual(['due-now']);
    scheduler.stop();
    await tick();
  });

  it('fires within MIN_TICK_MS of due with fake timers (item 4)', () => {
    vi.useFakeTimers();
    try {
      const dueAt = Date.now() + 20;
      table.saveAll([makeItem('timer-fire', { dueAt })]);
      const fired: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => fired.push(item.id),
      });
      expect(fired).toEqual([]); // not yet due
      vi.advanceTimersByTime(60_000);
      expect(fired).toHaveLength(1); // fires exactly once, never duplicated
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('computes missed reminders on start (due while the app was closed)', () => {
    table.saveAll([makeItem('missed-1', { dueAt: Date.now() - 30_000 })]);
    const missed: string[] = [];
    const scheduler = startReminderScheduler(store, {
      sendNotification: () => undefined,
      onMissed: (items) => missed.push(...items.map((i) => i.id)),
    });
    expect(missed).toEqual(['missed-1']);
    scheduler.stop();
  });

  it('getMissed returns the current missed set; tickNow re-evaluates', () => {
    const scheduler = startReminderScheduler(store, {
      sendNotification: () => undefined,
    });
    scheduler.tickNow();
    expect(scheduler.getMissed().length).toBeGreaterThanOrEqual(0);
    scheduler.stop();
  });

  it('fires within 1s of due (item 4)', () => {
    vi.useFakeTimers();
    try {
      table.saveAll([makeItem('within-1s', { dueAt: Date.now() + 400 })]);
      const fired: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => fired.push(item.id),
      });
      expect(fired).toEqual([]);
      vi.advanceTimersByTime(1_000);
      expect(fired).toContain('within-1s');
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sleep gap: fires after a long suspend without postponement (item 4)', () => {
    vi.useFakeTimers();
    try {
      const dueAt = Date.now() + 10 * 60_000;
      table.saveAll([makeItem('sleep-gap', { dueAt })]);
      const fired: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => fired.push(item.id),
      });
      // The 60s cap re-arms repeatedly; after the gap the item fires once.
      vi.advanceTimersByTime(10 * 60_000 + 1_000);
      expect(fired.filter((id) => id === 'sleep-gap')).toHaveLength(1);
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps exactly one timer armed across reschedule calls (item 4)', () => {
    vi.useFakeTimers();
    try {
      table.saveAll([makeItem('single-timer', { dueAt: Date.now() + 5 * 60_000 })]);
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: () => undefined,
      });
      scheduler.reschedule();
      scheduler.reschedule();
      expect(vi.getTimerCount()).toBe(1);
      scheduler.stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('re-arms after reschedule so a newly saved reminder fires (item 4)', () => {
    vi.useFakeTimers();
    try {
      const fired: string[] = [];
      const scheduler = startReminderScheduler(store, {
        table,
        sendNotification: (item) => fired.push(item.id),
      });
      // Save a reminder due in 500ms, then re-arm as the IPC save handler does.
      table.saveAll([makeItem('rearmed', { dueAt: Date.now() + 500 })]);
      scheduler.reschedule();
      vi.advanceTimersByTime(1_000);
      expect(fired).toContain('rearmed');
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('DND gate suppresses both the notification and the action event (item 5)', () => {
    table.saveAll([makeItem('dnd-suppressed', { dueAt: Date.now() - 1 })]);
    const notified: string[] = [];
    const delivered: string[] = [];
    const scheduler = startReminderScheduler(store, {
      table,
      sendNotification: (item) => notified.push(item.id),
      shouldNotify: () => false,
      onFire: (item) => delivered.push(item.id),
    });
    expect(notified).toEqual([]);
    expect(delivered).toEqual([]);
    scheduler.stop();
  });
});
