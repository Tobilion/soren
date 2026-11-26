// Reminder scheduler (Phase 6e).
//
// Real scheduler in the Electron main process:
//  - persists reminders in the `reminders` table (see `remindersTableStore.ts`)
//  - on start, computes missed reminders (due while the app was closed, via
//    `evaluateRemindersTick` from the pure Stage A scheduler logic in
//    `src/core/scheduler/scheduler.ts`)
//  - arms a single timer to the next due occurrence (drift-corrected, capped at
//    MAX_TICK_MS); each tick re-evaluates and fires due items via Electron's
//    native `Notification` (best-effort; documented)
//
// Notifications suppressed by the OS (Windows Focus Assist) are surfaced
// in-app later (6e documented honestly); the scheduler itself is unaffected.

import { Notification, powerMonitor } from 'electron';
import { evaluateRemindersTick, type SchedulerTickResult } from '@/core/scheduler/scheduler';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { logMainEvent } from '../crash/crashLogging';
import { createRemindersTableStore } from './remindersTableStore';

export interface ReminderSchedulerOptions {
  /** Table store backing the reminders (defaults to a new one on `store`). */
  table?: ReturnType<typeof createRemindersTableStore>;
  /** Native notification sender; overridable in tests. */
  sendNotification?: (item: ReminderItem) => void;
  /** Do-not-disturb gate: when false, no notification and no action event. */
  shouldNotify?: () => boolean;
  /** Native notification click (item fired). */
  onNotificationClick?: (item: ReminderItem) => void;
  /** Native toast "Snooze 10 min" button. */
  onNotificationSnooze?: (item: ReminderItem, minutes: number) => void;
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
  /** Re-arm the next-due timer (called after the table changes or the OS resumes). */
  reschedule(): void;
}

export const MAX_TICK_MS = 60_000;
export const MIN_TICK_MS = 100;

/**
 * Drift-corrected delay to the next wake-up: earliest effective due time, or a
 * minimum tick when something is already due. Capped so a long sleep doesn't
 * postpone anything by more than MAX_TICK_MS.
 */
export function computeNextTickMs(items: ReminderItem[], nowMs: number): number {
  const pending = items.filter((i) => i.completedAt == null);
  const earliest = pending.length > 0 ? Math.min(...pending.map((i) => i.dueAt)) : Infinity;
  const delta = earliest - nowMs;
  if (delta <= 0) return MIN_TICK_MS;
  return Math.min(Math.max(delta, MIN_TICK_MS), MAX_TICK_MS);
}

export function startReminderScheduler(
  store: SqliteStore,
  options: ReminderSchedulerOptions = {},
): ReminderScheduler {
  const table = options.table ?? createRemindersTableStore(store);
  const missed: ReminderItem[] = [];
  let timer: NodeJS.Timeout | null = null;
  let stopped = false;

  const sendNotification = options.sendNotification ?? ((item: ReminderItem) => {
    const notification = new Notification({
      title: item.title,
      // Windows toast buttons (Electron NotificationAction). Ignored on other OSes.
      actions: [
        { type: 'button', text: 'Open' },
        { type: 'button', text: 'Snooze 10 min' },
      ],
    });
    notification.on('click', () => options.onNotificationClick?.(item));
    notification.on('action', (details) => {
      if (details.actionIndex === 0) options.onNotificationClick?.(item);
      else if (details.actionIndex === 1) options.onNotificationSnooze?.(item, 10);
    });
    notification.show();
  });

  function fire(item: ReminderItem): void {
    if (options.shouldNotify && !options.shouldNotify()) {
      logMainEvent(`Reminder suppressed by Do-not-disturb: ${item.id}`);
      return;
    }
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
    if (timer) clearTimeout(timer);
    const delay = computeNextTickMs(table.listPending(), Date.now());
    timer = setTimeout(() => {
      timer = null;
      tickNow();
      scheduleNext(); // re-arm on any change
    }, delay);
  }

  function resume(): void {
    tickNow();
    scheduleNext();
  }

  // Startup: compute missed reminders first, then begin the single-timer loop.
  tickNow();
  options.onMissed?.(missed);
  powerMonitor?.on?.('resume', resume);
  powerMonitor?.on?.('unlock-screen', resume);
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
    reschedule: scheduleNext,
  };
}
