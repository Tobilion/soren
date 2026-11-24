import { format } from 'date-fns';
import { getEffectiveDueAt } from '@/core/scheduler/scheduler';
import type { ReminderItem, ReminderRepeatRule } from '@/services/reminders/reminders.types';

export interface ReminderGroups {
  overdue: ReminderItem[];
  today: ReminderItem[];
  tomorrow: ReminderItem[];
  later: ReminderItem[];
  completed: ReminderItem[];
}

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function groupReminders(reminders: ReminderItem[], nowMs: number): ReminderGroups {
  const todayStart = startOfLocalDay(nowMs);
  const tomorrowStart = todayStart + 86_400_000;
  const dayAfterTomorrowStart = tomorrowStart + 86_400_000;

  const groups: ReminderGroups = {
    overdue: [],
    today: [],
    tomorrow: [],
    later: [],
    completed: [],
  };

  for (const item of reminders) {
    if (item.completedAt !== null) {
      groups.completed.push(item);
      continue;
    }

    const effective = getEffectiveDueAt(item);
    if (item.missed || effective < nowMs) {
      groups.overdue.push(item);
    } else if (effective < tomorrowStart) {
      groups.today.push(item);
    } else if (effective < dayAfterTomorrowStart) {
      groups.tomorrow.push(item);
    } else {
      groups.later.push(item);
    }
  }

  const byDueAsc = (a: ReminderItem, b: ReminderItem) =>
    getEffectiveDueAt(a) - getEffectiveDueAt(b);
  groups.overdue.sort(byDueAsc);
  groups.today.sort(byDueAsc);
  groups.tomorrow.sort(byDueAsc);
  groups.later.sort(byDueAsc);
  groups.completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

  return groups;
}

export function formatReminderRepeatLabel(repeat: ReminderRepeatRule): string {
  if (repeat === 'none') return 'Once';
  if (typeof repeat === 'object' && 'everyMinutes' in repeat) {
    if (repeat.everyMinutes >= 1440 && repeat.everyMinutes % 1440 === 0) {
      const days = repeat.everyMinutes / 1440;
      return days === 1 ? 'Daily' : `Every ${days} days`;
    }
    return `Every ${repeat.everyMinutes}m`;
  }
  switch (repeat) {
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return 'Weekdays';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
  }
}

export function formatReminderDueLabel(item: ReminderItem, nowMs: number): string {
  const due = getEffectiveDueAt(item);
  const dayStart = startOfLocalDay(due);
  const todayStart = startOfLocalDay(nowMs);
  const tomorrowStart = todayStart + 86_400_000;
  const yesterdayStart = todayStart - 86_400_000;

  const timeStr = format(due, 'h:mm a');
  let dayLabel = format(due, 'EEE, MMM d');
  if (dayStart === todayStart) dayLabel = 'Today';
  else if (dayStart === tomorrowStart) dayLabel = 'Tomorrow';
  else if (dayStart === yesterdayStart) dayLabel = 'Yesterday';

  if (item.snoozedUntil !== null) {
    return `Snoozed · ${dayLabel} ${timeStr}`;
  }
  if (item.missed && item.completedAt === null) {
    return `Missed · ${dayLabel} ${timeStr}`;
  }
  return `${dayLabel} · ${timeStr}`;
}
