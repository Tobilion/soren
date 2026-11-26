// Perf-only suite: focus aggregation over 10,000 sessions (Phase 6e, item 7).
// Budget and assertions are unchanged from the original functional suite.

import { expect, it } from 'vitest';
import { aggregateDailyFocusMinutes } from '../focusMath';

it('aggregates 10,000 focus sessions cleanly under 100ms', () => {
  const t0 = new Date(2026, 2, 1, 9, 0, 0).getTime();
  const sessions = Array.from({ length: 10_000 }, (_, i) => ({
    startedAt: t0 + (i % 100) * 600_000,
    endedAt: t0 + (i % 100) * 600_000 + 25 * 60_000,
    pausedMs: 0,
  }));
  const start = performance.now();
  const map = aggregateDailyFocusMinutes(sessions);
  const elapsed = performance.now() - start;
  expect(Object.values(map).reduce((a, b) => a + b, 0)).toBeGreaterThan(200_000);
  expect(elapsed).toBeLessThan(100);
});
