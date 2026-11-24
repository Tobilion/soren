import { format } from 'date-fns';
import { nowMs as clockNowMs } from '@/core/clock';
import { addMonthsClamped, getEffectiveDueAt } from '@/core/scheduler/scheduler';
import type { ReminderItem } from '@/services/reminders/reminders.types';

export type WeekStartDay = 0 | 1; // 0 = Sunday, 1 = Monday

export interface MonthCell {
  dateKey: string;
  dayStartMs: number;
  dayOfMonth: number;
  monthZeroBased: number;
  year: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export interface CalendarOccurrence {
  occurrenceKey: string;
  reminder: ReminderItem;
  dueAt: number;
  dayKey: string;
  isRepeating: boolean;
  isOverdue: boolean;
  isCompleted: boolean;
}

export interface OccurrencesResult {
  instances: CalendarOccurrence[];
  hitCap: boolean;
}

export function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dayKeyToStartMs(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
}

export function shiftMonth(year: number, monthZeroBased: number, deltaMonths: number): {
  year: number;
  monthZeroBased: number;
} {
  const total = year * 12 + monthZeroBased + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12;
  return { year: nextYear, monthZeroBased: nextMonth };
}

/**
 * Always returns 42 (6x7) local calendar cells covering the month view.
 */
export function buildMonthGrid(
  year: number,
  monthZeroBased: number,
  weekStartDay: WeekStartDay = 1,
  nowMs = clockNowMs(),
): MonthCell[] {
  const firstOfMonth = new Date(year, monthZeroBased, 1, 0, 0, 0, 0);
  const firstWeekday = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const leadingOverflow = (firstWeekday - weekStartDay + 7) % 7;
  const todayKey = localDayKey(nowMs);

  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(year, monthZeroBased, 1 - leadingOverflow + i, 0, 0, 0, 0);
    const ms = d.getTime();
    const key = localDayKey(ms);
    cells.push({
      dateKey: key,
      dayStartMs: ms,
      dayOfMonth: d.getDate(),
      monthZeroBased: d.getMonth(),
      year: d.getFullYear(),
      inCurrentMonth: d.getFullYear() === year && d.getMonth() === monthZeroBased,
      isToday: key === todayKey,
    });
  }
  return cells;
}

export function rangeForWeek(
  anchorMs: number,
  weekStartDay: WeekStartDay = 1,
): { startMs: number; endMs: number; days: MonthCell[] } {
  const d = new Date(anchorMs);
  const anchorStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const offset = (anchorStart.getDay() - weekStartDay + 7) % 7;
  const startDate = new Date(
    anchorStart.getFullYear(),
    anchorStart.getMonth(),
    anchorStart.getDate() - offset,
    0,
    0,
    0,
    0,
  );
  const todayKey = localDayKey(clockNowMs());
  const days: MonthCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const ms = cur.getTime();
    const key = localDayKey(ms);
    days.push({
      dateKey: key,
      dayStartMs: ms,
      dayOfMonth: cur.getDate(),
      monthZeroBased: cur.getMonth(),
      year: cur.getFullYear(),
      inCurrentMonth: true,
      isToday: key === todayKey,
    });
  }
  const endDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + 7);
  return {
    startMs: startDate.getTime(),
    endMs: endDate.getTime() - 1,
    days,
  };
}

export function rangeForAgenda(startDayMs: number, days = 30): { startMs: number; endMs: number } {
  const s = new Date(startOfLocalDay(startDayMs));
  const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + days, 0, 0, 0, 0);
  return { startMs: s.getTime(), endMs: e.getTime() - 1 };
}

function advanceLocalOccurrence(
  baseMs: number,
  stepIndex: number,
  repeat: ReminderItem['repeat'],
  anchorDay: number,
): number | null {
  if (stepIndex === 0) return baseMs;
  if (repeat === 'none') return null;

  if (typeof repeat === 'object' && 'everyMinutes' in repeat) {
    return baseMs + stepIndex * Math.max(1, repeat.everyMinutes) * 60_000;
  }
  if (repeat === 'monthly') {
    return addMonthsClamped(baseMs, stepIndex, anchorDay);
  }
  const base = new Date(baseMs);
  if (repeat === 'daily') {
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + stepIndex,
      base.getHours(),
      base.getMinutes(),
      base.getSeconds(),
      0,
    ).getTime();
  }
  if (repeat === 'weekly') {
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + stepIndex * 7,
      base.getHours(),
      base.getMinutes(),
      base.getSeconds(),
      0,
    ).getTime();
  }
  return null;
}

/**
 * Expands all reminders and repeating occurrences inside `[rangeStartMs, rangeEndMs]`
 * up to `cap` (default 500) items. Optimized for 5,000+ reminder lists (< 100ms).
 */
export function occurrencesInRange(
  reminders: ReminderItem[],
  rangeStartMs: number,
  rangeEndMs: number,
  nowMs = clockNowMs(),
  cap = 500,
): OccurrencesResult {
  const instances: CalendarOccurrence[] = [];
  let hitCap = false;

  const pushInstance = (item: ReminderItem, atMs: number, suffix: string) => {
    if (instances.length >= cap) {
      hitCap = true;
      return false;
    }
    const isCompleted = item.completedAt !== null;
    instances.push({
      occurrenceKey: `${item.id}:${suffix}`,
      reminder: item,
      dueAt: atMs,
      dayKey: localDayKey(atMs),
      isRepeating: item.repeat !== 'none',
      isOverdue: !isCompleted && (item.missed || atMs < nowMs),
      isCompleted,
    });
    return true;
  };

  for (let i = 0; i < reminders.length; i += 1) {
    if (instances.length >= cap) {
      hitCap = true;
      break;
    }
    const item = reminders[i]!;
    const effective = getEffectiveDueAt(item);

    if (item.completedAt !== null || item.repeat === 'none') {
      if (effective >= rangeStartMs && effective <= rangeEndMs) {
        pushInstance(item, effective, String(effective));
      }
      continue;
    }

    if (effective > rangeEndMs) continue;

    if (item.repeat === 'weekdays') {
      const base = new Date(effective);
      const hr = base.getHours();
      const min = base.getMinutes();
      const sec = base.getSeconds();
      const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hr, min, sec, 0);
      if (cur.getTime() < rangeStartMs) {
        const diffDays = Math.floor((rangeStartMs - cur.getTime()) / 86_400_000);
        if (diffDays > 1) cur.setDate(cur.getDate() + diffDays - 1);
      }
      let guard = 0;
      while (cur.getTime() <= rangeEndMs && guard < 1200) {
        guard += 1;
        const t = cur.getTime();
        const dow = cur.getDay();
        if (t >= effective && t >= rangeStartMs && dow !== 0 && dow !== 6) {
          if (!pushInstance(item, t, String(t))) break;
        }
        cur.setDate(cur.getDate() + 1);
      }
      continue;
    }

    if (typeof item.repeat === 'object' && 'everyMinutes' in item.repeat) {
      const stepMs = Math.max(1, item.repeat.everyMinutes) * 60_000;
      let stepIndex = effective < rangeStartMs ? Math.ceil((rangeStartMs - effective) / stepMs) : 0;
      let occ = effective + stepIndex * stepMs;
      while (occ <= rangeEndMs) {
        if (!pushInstance(item, occ, `${stepIndex}-${occ}`)) break;
        stepIndex += 1;
        occ = effective + stepIndex * stepMs;
      }
      continue;
    }

    const anchorDay = new Date(item.dueAt).getDate();
    let stepIndex = 0;
    if (effective < rangeStartMs) {
      if (item.repeat === 'daily') {
        stepIndex = Math.max(0, Math.floor((rangeStartMs - effective) / 86_400_000) - 1);
      } else if (item.repeat === 'weekly') {
        stepIndex = Math.max(0, Math.floor((rangeStartMs - effective) / (7 * 86_400_000)) - 1);
      }
    }

    let guard = 0;
    while (guard < 400) {
      guard += 1;
      const occ = advanceLocalOccurrence(effective, stepIndex, item.repeat, anchorDay);
      if (occ === null || occ > rangeEndMs) break;
      if (occ >= rangeStartMs) {
        if (!pushInstance(item, occ, `${stepIndex}-${occ}`)) break;
      }
      stepIndex += 1;
    }
  }

  return { instances, hitCap };
}

export function bucketByDay(
  instances: CalendarOccurrence[],
): Record<string, CalendarOccurrence[]> {
  const map: Record<string, CalendarOccurrence[]> = {};
  for (let i = 0; i < instances.length; i += 1) {
    const inst = instances[i]!;
    let list = map[inst.dayKey];
    if (!list) {
      list = [];
      map[inst.dayKey] = list;
    }
    list.push(inst);
  }
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i += 1) {
    map[keys[i]!]!.sort((a, b) => a.dueAt - b.dueAt);
  }
  return map;
}

/**
 * Reschedules a one-time reminder to `targetDayStartMs`, keeping original local time-of-day.
 * Returns `null` if the reminder repeats (repeating reminders must be edited via the form).
 */
export function moveToDay(
  item: ReminderItem,
  targetDayStartMs: number,
  nowMs = clockNowMs(),
): ReminderItem | null {
  if (item.repeat !== 'none') return null;
  const orig = new Date(getEffectiveDueAt(item));
  const target = new Date(targetDayStartMs);
  const nextDue = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
    orig.getHours(),
    orig.getMinutes(),
    orig.getSeconds(),
    0,
  ).getTime();

  return {
    ...item,
    dueAt: nextDue,
    snoozedUntil: null,
    lastOccurrenceAt: null,
    missed: item.completedAt === null && nextDue < nowMs - 1_500,
    updatedAt: nowMs,
  };
}

export function formatCellAriaLabel(dayStartMs: number, count: number): string {
  const dateLabel = format(dayStartMs, 'EEEE d MMMM');
  const countLabel =
    count === 0 ? 'no reminders' : count === 1 ? '1 reminder' : `${count} reminders`;
  return `${dateLabel}, ${countLabel}`;
}
