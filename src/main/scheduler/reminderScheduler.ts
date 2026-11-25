// Reminder scheduler (Phase 6e).
//
// Real scheduler in the Electron main process:
//  - persists reminders in the `reminders` table (see `remindersTableStore.ts`)
//  - on start, computes missed reminders (due while the app was closed, via
//    `evaluateRemindersTick` from the pure Stage A scheduler logic in
//    `src/core/scheduler/scheduler.ts`)
//  - arms a timer per poll interval; each tick re-evaluates and fires due items
//    via Electron's native `Notification` (best-effort; documented)
//
// Notifications suppressed by the OS (Windows Focus Assist) are surfaced
// in-app later (6e documented honestly); the scheduler itself is unaffected.

import { Notification } from 'electron';
import { evaluateRemindersTick, type SchedulerTickResult } from '@/core/scheduler/scheduler';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { logMainEvent } from '../crash/crashLogging';
import { createRemindersTableStore } from './remindersTableStore';

export interface ReminderSchedulerOptions {
  /** Table store backing the reminders (defaults to a new one on `store`). */
  table?: ReturnType<typeof createRemindersTableStore>;
  /** Tick interval in ms (default 30_000). */
  pollMs?: number;
  /** Native notification sender; overridable in tests. */
  sendNotification?: (item: ReminderItem) => void;
  /** Native notification click (item fired). */
  onNotificationClick?: (item: ReminderItem) => void;
  /** Called with missed reminders on startup (app was closed while due). */
  onMissed?: (items: ReminderItem[]) => void;
  /** Called when a reminder fires (after notification). */
  onFire?: (item: ReminderItem) => void;
}

export interface ReminderScheduler {
  stop(): void;
  getMissed(): ReminderItem[];
  listDue(): ReminderItem[];
  tickNow(): void;
}

const DEFAULT_POLL_MS = 30_000;

export function startReminderScheduler(
  store: SqliteStore,
  options: ReminderSchedulerOptions = {},
): ReminderScheduler {
  const table = options.table ?? createRemindersTableStore(store);
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const missed: ReminderItem[] = [];
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  const sendNotification = options.sendNotification ?? ((item: ReminderItem) => {
    const notification = new Notification({ title: item.title });
    notification.on('click', () => options.onNotificationClick?.(item));
    notification.show();
  });

  function fire(item: ReminderItem): void {
    try {
      sendNotification(item);
      logMainEvent(`Reminder fired: ${item.id} "${item.title}" dueAt=${item.dueAt}`);
      options.onFire?.(item);
    } catch (error) {
      logMainEvent(`Reminder notification failed for ${item.id}: ${(error as Error).message}`);
    }
  }

  function tickNow(): SchedulerTickResult {
    const nowMs = Date.now();
    const items = table.listPending();
    const result: SchedulerTickResult = evaluateRemindersTick(items, nowMs);
    if (result.changed) {
      table.saveAll(result.updatedReminders);
    }
    missed.length = 0;
    missed.push(...result.missedItems);
    for (const item of result.dueItems) {
      fire(item);
    }
    return result;
  }

  function scheduleNext(): void {
    if (stopped) return;
    timer = setTimeout(() => {
      timer = null;
      tickNow();
      scheduleNext();
    }, pollMs);
  }

  // Startup: compute missed reminders first, then begin the poll loop.
  tickNow();
  options.onMissed?.(missed);
  scheduleNext();

  return {
    stop(): void {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    getMissed: () => [...missed],
    listDue: () => table.listPending().filter((item) => item.dueAt <= Date.now()),
    tickNow,
  };
}
