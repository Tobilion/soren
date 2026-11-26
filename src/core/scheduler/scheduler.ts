import type { ReminderItem, ReminderRepeatRule } from '@/services/reminders/reminders.types';

export type SnoozeOption = 5 | 15 | 60 | 'tomorrow';

export interface SchedulerTickResult {
  dueItems: ReminderItem[];
  missedItems: ReminderItem[];
  updatedReminders: ReminderItem[];
  changed: boolean;
}

export function daysInMonth(year: number, monthZeroBased: number): number {
  return new Date(year, monthZeroBased + 1, 0).getDate();
}

/**
 * Advances a local-calendar timestamp across months while preserving the
 * original anchor day (e.g. Jan 31 -> Feb 28/29 -> Mar 31).
 */
export function addMonthsClamped(baseMs: number, monthsToAdd: number, anchorDay?: number): number {
  const d = new Date(baseMs);
  const originalDay = anchorDay ?? d.getDate();
  const totalMonths = d.getFullYear() * 12 + d.getMonth() + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(originalDay, maxDay);
  return new Date(
    targetYear,
    targetMonth,
    clampedDay,
    d.getHours(),
    d.getMinutes(),
    0,
    0,
  ).getTime();
}

/**
 * Computes the next trigger timestamp after `afterMs` in local calendar time
 * (immune to 23h/25h DST drift on calendar repeats).
 */
export function computeNextOccurrence(
  dueAt: number,
  repeat: ReminderRepeatRule,
  afterMs: number,
  anchorDay = new Date(dueAt).getDate(),
): number | null {
  if (repeat === 'none') return null;

  if (typeof repeat === 'object' && 'everyMinutes' in repeat) {
    const stepMs = Math.max(1, repeat.everyMinutes) * 60_000;
    if (dueAt > afterMs) return dueAt;
    const steps = Math.floor((afterMs - dueAt) / stepMs) + 1;
    return dueAt + steps * stepMs;
  }

  const base = new Date(dueAt);
  const hr = base.getHours();
  const min = base.getMinutes();

  if (repeat === 'daily') {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hr, min, 0, 0);
    while (candidate.getTime() <= afterMs) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate.getTime();
  }

  if (repeat === 'weekdays') {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hr, min, 0, 0);
    while (candidate.getTime() <= afterMs || candidate.getDay() === 0 || candidate.getDay() === 6) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate.getTime();
  }

  if (repeat === 'weekly') {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hr, min, 0, 0);
    while (candidate.getTime() <= afterMs) {
      candidate.setDate(candidate.getDate() + 7);
    }
    return candidate.getTime();
  }

  if (repeat === 'monthly') {
    let monthsAhead = 1;
    let candidate = addMonthsClamped(dueAt, monthsAhead, anchorDay);
    while (candidate <= afterMs && monthsAhead < 240) {
      monthsAhead += 1;
      candidate = addMonthsClamped(dueAt, monthsAhead, anchorDay);
    }
    return candidate;
  }

  return null;
}

export function getEffectiveDueAt(item: ReminderItem): number {
  return item.snoozedUntil ?? item.dueAt;
}

/**
 * Evaluates all uncompleted reminders against an injected `nowMs` clock.
 * - Fires reminders whose effective trigger time has arrived (`<= nowMs`).
 * - De-duplicates by `(id, effectiveDue)` via `lastOccurrenceAt`.
 * - Marks reminders set in the past or missed while the app was closed (`nowMs - effectiveDue >= 1500ms`)
 *   with `missed: true` so they are never silently dropped.
 */
export function evaluateRemindersTick(
  reminders: ReminderItem[],
  nowMs: number,
  missedGraceMs = 1_500,
): SchedulerTickResult {
  const dueItems: ReminderItem[] = [];
  const missedItems: ReminderItem[] = [];
  let changed = false;

  const updatedReminders = reminders.map((item) => {
    if (item.completedAt !== null) return item;

    const effectiveDue = getEffectiveDueAt(item);
    if (effectiveDue > nowMs) return item;

    // De-duplicate exact occurrence that already fired
    if (item.lastOccurrenceAt === effectiveDue) {
      return item;
    }

    const wasMissed = nowMs - effectiveDue >= missedGraceMs || item.missed;
    const firedItem: ReminderItem = {
      ...item,
      firedAt: nowMs,
      lastOccurrenceAt: effectiveDue,
      snoozedUntil: null,
      missed: wasMissed,
      updatedAt: nowMs,
    };

    changed = true;
    dueItems.push(firedItem);
    if (wasMissed) {
      missedItems.push(firedItem);
    }
    return firedItem;
  });

  return {
    dueItems,
    missedItems,
    updatedReminders,
    changed,
  };
}

/** Snooze by an arbitrary number of minutes (used by native toast actions). */
export function snoozeReminderByMinutes(
  item: ReminderItem,
  minutes: number,
  nowMs: number,
): ReminderItem {
  return {
    ...item,
    snoozedUntil: nowMs + minutes * 60_000,
    missed: false,
    lastOccurrenceAt: null,
    updatedAt: nowMs,
  };
}

export function snoozeReminderItem(
  item: ReminderItem,
  option: SnoozeOption,
  nowMs: number,
): ReminderItem {
  if (option !== 'tomorrow') return snoozeReminderByMinutes(item, option, nowMs);

  const d = new Date(nowMs);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return {
    ...item,
    snoozedUntil: d.getTime(),
    missed: false,
    lastOccurrenceAt: null,
    updatedAt: nowMs,
  };
}

export function completeReminderItem(
  item: ReminderItem,
  nowMs: number,
): { updated: ReminderItem; rescheduledNextAt: number | null } {
  if (item.repeat !== 'none') {
    const baseAnchor = new Date(item.dueAt).getDate();
    const nextDue = computeNextOccurrence(item.dueAt, item.repeat, nowMs, baseAnchor);
    if (nextDue !== null) {
      return {
        rescheduledNextAt: nextDue,
        updated: {
          ...item,
          dueAt: nextDue,
          completedAt: null,
          snoozedUntil: null,
          firedAt: null,
          lastOccurrenceAt: null,
          missed: false,
          updatedAt: nowMs,
        },
      };
    }
  }

  return {
    rescheduledNextAt: null,
    updated: {
      ...item,
      completedAt: nowMs,
      snoozedUntil: null,
      missed: false,
      updatedAt: nowMs,
    },
  };
}

/**
 * Drift-corrected next timeout delay until the earliest upcoming reminder
 * trigger, bounded by `maxDelayMs`.
 */
export function computeNextTickDelayMs(
  reminders: ReminderItem[],
  nowMs: number,
  maxDelayMs = 15_000,
): number {
  let earliest = Infinity;
  for (const item of reminders) {
    if (item.completedAt !== null) continue;
    const due = getEffectiveDueAt(item);
    if (item.lastOccurrenceAt === due) continue;
    const delta = due - nowMs;
    if (delta <= 0) return 250;
    if (delta < earliest) earliest = delta;
  }
  if (!Number.isFinite(earliest)) return maxDelayMs;
  return Math.max(250, Math.min(maxDelayMs, earliest));
}
