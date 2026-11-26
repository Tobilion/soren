// Native-toast "Snooze 10 min" action (Phase 6e, item 9).

import { snoozeReminderByMinutes } from '@/core/scheduler/scheduler';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import type { RemindersTableStore } from './remindersTableStore';

/** Snooze an occurrence in the main-process table; returns the updated item. */
export function snoozeReminderInTable(
  table: RemindersTableStore,
  id: string,
  minutes: number,
  nowMs: number,
): ReminderItem | null {
  const items = table.listAll();
  const current = items.find((item) => item.id === id);
  if (!current || current.completedAt !== null) return null;

  const snoozed = snoozeReminderByMinutes(current, minutes, nowMs);
  table.saveAll(items.map((item) => (item.id === id ? snoozed : item)));
  return snoozed;
}
