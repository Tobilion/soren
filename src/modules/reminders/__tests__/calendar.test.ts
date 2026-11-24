import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import {
  bucketByDay,
  buildMonthGrid,
  moveToDay,
  occurrencesInRange,
  rangeForAgenda,
  rangeForWeek,
} from '../logic/calendar';

function makeItem(id: string, dueAt: number, repeat: ReminderItem['repeat'] = 'none'): ReminderItem {
  return {
    id,
    title: `Task ${id}`,
    dueAt,
    repeat,
    priority: 'medium',
    completedAt: null,
    snoozedUntil: null,
    firedAt: null,
    lastOccurrenceAt: null,
    missed: false,
    notifyBrowser: false,
    action: { type: 'none' },
    createdAt: dueAt - 1000,
    updatedAt: dueAt - 1000,
  };
}

describe('Phase 4D Reminders Calendar Logic', () => {
  test('Feb 2028 leap year grid has 42 cells and includes Feb 29 for Mon & Sun starts', () => {
    for (const weekStart of [0, 1] as const) {
      const cells = buildMonthGrid(2028, 1, weekStart, new Date(2028, 1, 15).getTime());
      assert.equal(cells.length, 42);
      const febDays = cells.filter((c) => c.inCurrentMonth);
      assert.equal(febDays.length, 29);
      assert.equal(febDays.some((c) => c.dateKey === '2028-02-29'), true);
      assert.equal(new Date(cells[0]!.dayStartMs).getDay(), weekStart);
      assert.equal(new Date(cells[41]!.dayStartMs).getDay(), (weekStart + 6) % 7);
    }
  });

  test('Month grid aligns correctly across all 7 starting weekdays for Mon & Sun starts', () => {
    // 2026 months starting on each weekday:
    // Feb=Sun(0), Jun=Mon(1), Sep=Tue(2), Apr=Wed(3), Jan=Thu(4), May=Fri(5), Aug=Sat(6)
    const monthsByWeekday = [
      { year: 2026, month: 1, expectedDow: 0 },
      { year: 2026, month: 5, expectedDow: 1 },
      { year: 2026, month: 8, expectedDow: 2 },
      { year: 2026, month: 3, expectedDow: 3 },
      { year: 2026, month: 0, expectedDow: 4 },
      { year: 2026, month: 4, expectedDow: 5 },
      { year: 2026, month: 7, expectedDow: 6 },
    ];

    for (const m of monthsByWeekday) {
      assert.equal(new Date(m.year, m.month, 1).getDay(), m.expectedDow);
      for (const weekStart of [0, 1] as const) {
        const grid = buildMonthGrid(m.year, m.month, weekStart, new Date(m.year, m.month, 10).getTime());
        assert.equal(grid.length, 42);
        assert.equal(new Date(grid[0]!.dayStartMs).getDay(), weekStart);
        assert.equal(grid[0]!.dayOfMonth <= 7 || grid[0]!.dayOfMonth >= 25, true);
        const firstIdx = grid.findIndex((c) => c.inCurrentMonth && c.dayOfMonth === 1);
        assert.equal(firstIdx, (m.expectedDow - weekStart + 7) % 7);
      }
    }
  });

  test('occurrencesInRange handles Jan 31 monthly, daily 6w, weekdays, custom, and 500-cap', () => {
    const jan31 = new Date(2026, 0, 31, 9, 30, 0, 0).getTime();
    const monthlyItem = makeItem('m31', jan31, 'monthly');
    const janMarRes = occurrencesInRange(
      [monthlyItem],
      new Date(2026, 0, 1).getTime(),
      new Date(2026, 3, 5, 23, 59, 59).getTime(),
      jan31,
    );
    assert.deepEqual(
      janMarRes.instances.map((i) => i.dayKey),
      ['2026-01-31', '2026-02-28', '2026-03-31'],
    );

    const start6w = new Date(2026, 2, 2, 8, 0, 0, 0).getTime();
    const end6w = new Date(2026, 3, 12, 23, 59, 59, 999).getTime();
    const dailyRes = occurrencesInRange([makeItem('d', start6w, 'daily')], start6w, end6w, start6w);
    assert.equal(dailyRes.instances.length, 42);

    const weekdayRes = occurrencesInRange(
      [makeItem('wd', start6w, 'weekdays')],
      start6w,
      new Date(2026, 2, 8, 23, 59, 59).getTime(),
      start6w,
    );
    assert.equal(weekdayRes.instances.length, 5);

    const customFreq = makeItem('freq', start6w, { everyMinutes: 10 });
    const capped = occurrencesInRange([customFreq], start6w, end6w, start6w, 500);
    assert.equal(capped.hitCap, true);
    assert.equal(capped.instances.length, 500);
  });

  test('moveToDay preserves hour/min on one-time items and blocks repeating items', () => {
    const base = new Date(2026, 2, 10, 14, 45, 0, 0).getTime();
    const targetDay = new Date(2026, 2, 18, 0, 0, 0, 0).getTime();

    const oneTime = makeItem('single', base, 'none');
    const moved = moveToDay(oneTime, targetDay, base);
    assert.ok(moved);
    const md = new Date(moved.dueAt);
    assert.equal(md.getFullYear(), 2026);
    assert.equal(md.getMonth(), 2);
    assert.equal(md.getDate(), 18);
    assert.equal(md.getHours(), 14);
    assert.equal(md.getMinutes(), 45);

    const repeatItem = makeItem('rep', base, 'weekly');
    assert.equal(moveToDay(repeatItem, targetDay, base), null);
  });

  test('Week & Agenda range builders and 5,000-reminder bucketing stay well under 100ms', () => {
    const now = new Date(2026, 2, 11, 10, 0, 0, 0).getTime();
    const week = rangeForWeek(now, 1);
    assert.equal(week.days.length, 7);
    assert.equal(new Date(week.days[0]!.dayStartMs).getDay(), 1);

    const agenda = rangeForAgenda(now, 30);
    assert.equal(agenda.endMs > agenda.startMs, true);

    const bulk: ReminderItem[] = [];
    const monthStart = new Date(2026, 2, 1).getTime();
    for (let i = 0; i < 5000; i += 1) {
      bulk.push(makeItem(`b-${i}`, monthStart + (i % 120) * 86_400_000 + (i % 20) * 3_600_000, 'none'));
    }

    const t0 = performance.now();
    const grid = buildMonthGrid(2026, 2, 1, now);
    const occ = occurrencesInRange(
      bulk,
      grid[0]!.dayStartMs,
      grid[41]!.dayStartMs + 86_400_000 - 1,
      now,
      500,
    );
    const bucketed = bucketByDay(occ.instances);
    const elapsed = performance.now() - t0;

    assert.ok(Object.keys(bucketed).length > 0);
    assert.ok(elapsed < 100, `Expected <100ms for 5000 reminders, got ${elapsed.toFixed(2)}ms`);
    console.info(`[PERF] 5000-reminder calendar grid+occurrences+bucket took ${elapsed.toFixed(2)}ms`);
  });
});
