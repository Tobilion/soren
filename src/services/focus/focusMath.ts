import type { ActiveFocusSession, FocusSession } from './focus.types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfLocalDayMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function computeActiveElapsedMs(active: ActiveFocusSession, nowMs: number): number {
  const effectiveNow = active.pausedAt !== null ? active.pausedAt : nowMs;
  return Math.max(0, effectiveNow - active.startedAt - active.pausedMs);
}

export function computeSessionDurationMs(session: Pick<FocusSession, 'startedAt' | 'endedAt' | 'pausedMs'>): number {
  return Math.max(0, session.endedAt - session.startedAt - session.pausedMs);
}

/**
 * Splits a focus session cleanly across local calendar midnight boundaries.
 * Any pausedMs reduces total wall span proportionally across each covered day.
 */
export function splitSessionByMidnight(
  session: Pick<FocusSession, 'startedAt' | 'endedAt' | 'pausedMs'>,
): Record<string, number> {
  const totalWall = session.endedAt - session.startedAt;
  if (totalWall <= 0) return {};
  const activeTotal = Math.max(0, totalWall - session.pausedMs);
  if (activeTotal === 0) return {};

  const out: Record<string, number> = {};
  let cursor = session.startedAt;
  let allocated = 0;

  while (cursor < session.endedAt) {
    const dayStart = startOfLocalDayMs(cursor);
    const nextMidnight = dayStart + DAY_MS;
    const sliceEnd = Math.min(session.endedAt, nextMidnight);
    const wallSlice = sliceEnd - cursor;

    const isLast = sliceEnd >= session.endedAt;
    const activeSlice = isLast
      ? Math.max(0, activeTotal - allocated)
      : Math.round((wallSlice / totalWall) * activeTotal);

    const key = toLocalDateKey(cursor);
    out[key] = (out[key] ?? 0) + activeSlice;
    allocated += activeSlice;
    cursor = sliceEnd;
  }

  return out;
}

export function aggregateDailyFocusMinutes(
  sessions: Array<Pick<FocusSession, 'startedAt' | 'endedAt' | 'pausedMs'>>,
  active?: ActiveFocusSession | null,
  nowMs?: number,
): Record<string, number> {
  const msByDay: Record<string, number> = {};
  for (let i = 0; i < sessions.length; i += 1) {
    const splits = splitSessionByMidnight(sessions[i]!);
    for (const [dayKey, ms] of Object.entries(splits)) {
      msByDay[dayKey] = (msByDay[dayKey] ?? 0) + ms;
    }
  }
  if (active && nowMs !== undefined) {
    const effectiveEnd = active.pausedAt ?? nowMs;
    const splits = splitSessionByMidnight({
      startedAt: active.startedAt,
      endedAt: effectiveEnd,
      pausedMs: active.pausedMs,
    });
    for (const [dayKey, ms] of Object.entries(splits)) {
      msByDay[dayKey] = (msByDay[dayKey] ?? 0) + ms;
    }
  }

  const mins: Record<string, number> = {};
  for (const [key, ms] of Object.entries(msByDay)) {
    mins[key] = Math.round(ms / 60_000);
  }
  return mins;
}

export function aggregateByLabel(
  sessions: FocusSession[],
  rangeStartMs: number,
  rangeEndMs: number,
): Array<{ label: string; minutes: number; count: number }> {
  const map = new Map<string, { minutesMs: number; count: number }>();
  for (const s of sessions) {
    if (s.endedAt < rangeStartMs || s.startedAt > rangeEndMs) continue;
    const dur = computeSessionDurationMs(s);
    const cur = map.get(s.label) ?? { minutesMs: 0, count: 0 };
    cur.minutesMs += dur;
    cur.count += 1;
    map.set(s.label, cur);
  }
  return Array.from(map.entries())
    .map(([label, v]) => ({ label, minutes: Math.round(v.minutesMs / 60_000), count: v.count }))
    .sort((a, b) => b.minutes - a.minutes);
}

export interface RecoveryCheck {
  needsPrompt: boolean;
  cappedMinutes: number;
  effectiveEndAt: number;
}

export function evaluateActiveSessionRecovery(
  active: ActiveFocusSession,
  nowMs: number,
): RecoveryCheck {
  if (active.pausedAt !== null) {
    return { needsPrompt: false, cappedMinutes: 0, effectiveEndAt: active.pausedAt };
  }
  const elapsed = computeActiveElapsedMs(active, nowMs);
  if (active.plannedMs && active.startedAt + active.pausedMs + active.plannedMs <= nowMs) {
    const plannedEnd = active.startedAt + active.pausedMs + active.plannedMs;
    return {
      needsPrompt: true,
      cappedMinutes: Math.max(1, Math.round(active.plannedMs / 60_000)),
      effectiveEndAt: plannedEnd,
    };
  }
  if (elapsed > TWELVE_HOURS_MS) {
    const cappedEnd = active.startedAt + active.pausedMs + TWELVE_HOURS_MS;
    return {
      needsPrompt: true,
      cappedMinutes: Math.round(TWELVE_HOURS_MS / 60_000),
      effectiveEndAt: cappedEnd,
    };
  }
  return { needsPrompt: false, cappedMinutes: 0, effectiveEndAt: nowMs };
}

export function formatStopwatchClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function exportFocusSessionsCsv(sessions: FocusSession[]): string {
  const escape = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = sessions.map((s) => {
    const mins = Math.round(computeSessionDurationMs(s) / 60_000);
    return [
      escape(s.label),
      s.kind,
      new Date(s.startedAt).toISOString(),
      new Date(s.endedAt).toISOString(),
      String(mins),
      s.linkedRef ? `${s.linkedRef.type}:${s.linkedRef.id}` : '',
    ].join(',');
  });
  return ['label,kind,startedAt,endedAt,minutes,linkedRef', ...rows].join('\n');
}
