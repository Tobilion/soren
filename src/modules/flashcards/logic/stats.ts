import type { FlashcardItem, ReviewLogEntry } from '@/services/flashcards/flashcards.types';
import { DAY_MS } from '@/engines/studyflash/sm2';

export interface HeatmapCell {
  dateKey: string;
  reviews: number;
  focusMinutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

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

export function bucketActivityLevel(reviews: number, focusMinutes: number): 0 | 1 | 2 | 3 | 4 {
  const score = reviews + focusMinutes / 25;
  if (score <= 0) return 0;
  if (score < 3) return 1;
  if (score < 8) return 2;
  if (score < 16) return 3;
  return 4;
}

export function doesDayCountTowardStreak(reviews: number, focusMinutes: number): boolean {
  return reviews >= 1 || focusMinutes >= 10;
}

export function computeStudyStreak(
  reviewLog: Pick<ReviewLogEntry, 'timestamp'>[],
  dailyFocusMinutes: Record<string, number>,
  nowMs: number,
): number {
  const reviewsByDay = new Map<string, number>();
  for (const entry of reviewLog) {
    const key = toLocalDateKey(entry.timestamp);
    reviewsByDay.set(key, (reviewsByDay.get(key) ?? 0) + 1);
  }

  let dayStart = startOfLocalDayMs(nowMs);
  const todayKey = toLocalDateKey(dayStart);
  const todayActive = doesDayCountTowardStreak(
    reviewsByDay.get(todayKey) ?? 0,
    dailyFocusMinutes[todayKey] ?? 0,
  );
  if (!todayActive) {
    dayStart -= DAY_MS;
  }

  let streak = 0;
  for (let i = 0; i < 3650; i += 1) {
    const key = toLocalDateKey(dayStart - i * DAY_MS);
    const active = doesDayCountTowardStreak(
      reviewsByDay.get(key) ?? 0,
      dailyFocusMinutes[key] ?? 0,
    );
    if (!active) break;
    streak += 1;
  }
  return streak;
}

export function build26WeekHeatmap(
  reviewLog: Pick<ReviewLogEntry, 'timestamp'>[],
  dailyFocusMinutes: Record<string, number>,
  nowMs: number,
): HeatmapCell[] {
  const reviewsByDay = new Map<string, number>();
  for (const entry of reviewLog) {
    const key = toLocalDateKey(entry.timestamp);
    reviewsByDay.set(key, (reviewsByDay.get(key) ?? 0) + 1);
  }

  const totalDays = 26 * 7; // 182 days
  const todayStart = startOfLocalDayMs(nowMs);
  const cells: HeatmapCell[] = [];
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const key = toLocalDateKey(todayStart - offset * DAY_MS);
    const reviews = reviewsByDay.get(key) ?? 0;
    const focusMinutes = dailyFocusMinutes[key] ?? 0;
    cells.push({
      dateKey: key,
      reviews,
      focusMinutes,
      level: bucketActivityLevel(reviews, focusMinutes),
    });
  }
  return cells;
}

export function computeRetentionAndForecast(
  cards: Pick<FlashcardItem, 'dueAt' | 'suspended'>[],
  reviewLog: Pick<ReviewLogEntry, 'rating'>[],
  nowMs: number,
): { retentionPercent: number; dueNext7Days: number[] } {
  const totalReviews = reviewLog.length;
  const passed = reviewLog.filter((r) => r.rating >= 1).length;
  const retentionPercent = totalReviews === 0 ? 100 : Math.round((passed / totalReviews) * 100);

  const todayStart = startOfLocalDayMs(nowMs);
  const dueNext7Days = [0, 0, 0, 0, 0, 0, 0];
  for (const c of cards) {
    if (c.suspended) continue;
    if (c.dueAt <= todayStart + DAY_MS) {
      dueNext7Days[0] += 1;
    } else {
      const idx = Math.floor((c.dueAt - todayStart) / DAY_MS);
      if (idx >= 1 && idx < 7) {
        dueNext7Days[idx] += 1;
      }
    }
  }
  return { retentionPercent, dueNext7Days };
}
