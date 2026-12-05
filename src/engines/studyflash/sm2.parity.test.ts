import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS, reviewCardSM2, RATING_TO_QUALITY } from './sm2';
import { applySm2, previewIntervals } from '../../../test/fixtures/legacy-sm2.js';

/**
 * Phase 9b parity harness. The legacy fixture is a verbatim copy of StudyFlash's
 * `server/src/sm2.js`; Soren's engine is deliberately not changed to match it.
 * Every scheduling difference is classified here and reported in
 * docs/audit/studyflash-SM2-PARITY.md.
 */

const FIXED_NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const EASE_FACTORS = [1.3, 1.7, 2.3, 2.5, 2.8];
const INTERVALS = [0, 10 / 1440, 1, 6];
const REPETITIONS = [0, 1, 2, 4];
const RATINGS = [0, 1, 2, 3] as const;

type Rating = (typeof RATINGS)[number];

interface ParityRow {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  rating: Rating;
  legacy: { easeFactor: number; intervalDays: number; repetitions: number; dueAt: number };
  soren: { easeFactor: number; intervalDays: number; repetitions: number; dueAt: number };
  causes: string[];
}

function legacyDueAt(value: string): number {
  return Date.parse(`${value.replace(' ', 'T')}Z`);
}

function classify(row: Omit<ParityRow, 'causes'>): string[] {
  const causes: string[] = [];
  const { rating } = row;
  const efDiffers = row.legacy.easeFactor !== row.soren.easeFactor;
  const intervalDiffers = row.legacy.intervalDays !== row.soren.intervalDays;

  if (efDiffers) {
    causes.push(
      rating === 0
        ? 'Again quality map: legacy Again=2, Soren Again=1'
        : 'Ease-factor rounding: legacy 2 decimals, Soren 3 decimals',
    );
  }
  if (row.legacy.repetitions !== row.soren.repetitions) {
    causes.push('Hard sub-day reset: legacy increments repetitions, Soren restarts at 1');
  }
  if (intervalDiffers) {
    if (rating === 0) causes.push('Again interval: legacy 10 minutes, Soren learning-step 1 minute');
    else if (rating === 1) causes.push('Hard policy: legacy growth x0.8, Soren growth x1.2 or 0.5 day');
    else if (rating === 3) causes.push('Easy bonus: legacy has none, Soren adds 4/8-day floors and x1.3 growth');
    else if (row.repetitions < 2) causes.push('First/second review: legacy hard-codes 1 and 6 days');
    else causes.push('Good growth guard: Soren enforces at least previous interval + 1 day');
  }
  return causes;
}

function buildRows(): ParityRow[] {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW);
  const rows: ParityRow[] = [];
  for (const easeFactor of EASE_FACTORS) {
    for (const intervalDays of INTERVALS) {
      for (const repetitions of REPETITIONS) {
        for (const rating of RATINGS) {
          const legacyCard = { ease_factor: easeFactor, interval: intervalDays, repetitions };
          const legacy = applySm2(legacyCard, rating);
          const soren = reviewCardSM2(
            { easeFactor, intervalDays, repetitions, lapses: 0, learningStep: 0 },
            rating,
            { nowMs: FIXED_NOW, fuzzEnabled: false },
          );
          const base: Omit<ParityRow, 'causes'> = {
            easeFactor,
            intervalDays,
            repetitions,
            rating,
            legacy: {
              easeFactor: legacy.ease_factor,
              intervalDays: legacy.interval,
              repetitions: legacy.repetitions,
              dueAt: legacyDueAt(legacy.due_date),
            },
            soren: {
              easeFactor: soren.nextEaseFactor,
              intervalDays: soren.nextIntervalDays,
              repetitions: soren.nextRepetitions,
              dueAt: soren.nextDueAt,
            },
          };
          rows.push({ ...base, causes: classify(base) });
        }
      }
    }
  }
  return rows;
}

describe('StudyFlash SM-2 parity (Phase 9b)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('records and classifies every scheduling divergence across 320 generated inputs', () => {
    const rows = buildRows();
    expect(rows).toHaveLength(EASE_FACTORS.length * INTERVALS.length * REPETITIONS.length * RATINGS.length);

    const divergent = rows.filter(
      (row) =>
        row.legacy.easeFactor !== row.soren.easeFactor ||
        row.legacy.intervalDays !== row.soren.intervalDays ||
        row.legacy.repetitions !== row.soren.repetitions,
    );
    const unclassified = divergent.filter((row) => row.causes.length === 0);

    expect(unclassified).toEqual([]);
    expect(divergent.length).toBeGreaterThan(0);
    expect(RATING_TO_QUALITY).toEqual({ 0: 1, 1: 3, 2: 4, 3: 5 });
    const repetitionMismatch = rows.filter(
      (row) => row.legacy.repetitions !== row.soren.repetitions,
    );
    expect(
      repetitionMismatch.every((row) => row.rating === 1 && row.intervalDays < 1),
    ).toBe(true);

    const byRating = [0, 1, 2, 3].map((rating) => {
      const subset = rows.filter((row) => row.rating === rating);
      return {
        rating,
        inputs: subset.length,
        divergent: subset.filter((row) => row.causes.length > 0).length,
      };
    });
    const byCause = new Map<string, number>();
    for (const row of divergent) {
      for (const cause of row.causes) byCause.set(cause, (byCause.get(cause) ?? 0) + 1);
    }

    // Each distinct cause must be observable in the generated matrix; otherwise the
    // report would claim a divergence class the data never exercises.
    expect([...byCause.keys()].sort()).toEqual(
      [
        'Again interval: legacy 10 minutes, Soren learning-step 1 minute',
        'Again quality map: legacy Again=2, Soren Again=1',
        'Easy bonus: legacy has none, Soren adds 4/8-day floors and x1.3 growth',
        'First/second review: legacy hard-codes 1 and 6 days',
        'Good growth guard: Soren enforces at least previous interval + 1 day',
        'Hard policy: legacy growth x0.8, Soren growth x1.2 or 0.5 day',
        'Hard sub-day reset: legacy increments repetitions, Soren restarts at 1',
      ].sort(),
    );

    console.log('SM-2 parity matrix', {
      inputs: rows.length,
      divergent: divergent.length,
      matches: rows.length - divergent.length,
      byRating,
      byCause: Object.fromEntries([...byCause.entries()].sort()),
    });
  });

  it('keeps legacy preview intervals consistent with the legacy single-review function', () => {
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW);
    for (const easeFactor of EASE_FACTORS) {
      for (const intervalDays of INTERVALS) {
        for (const repetitions of REPETITIONS) {
          const card = { ease_factor: easeFactor, interval: intervalDays, repetitions };
          const preview = previewIntervals(card);
          const applied = RATINGS.map((rating) => applySm2(card, rating).interval);
          expect(preview).toEqual(applied);
        }
      }
    }
  });

  it('uses the legacy due-date arithmetic for the same interval', () => {
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW);
    const legacy = applySm2({ ease_factor: 2.5, interval: 6, repetitions: 2 }, 2);
    expect(legacyDueAt(legacy.due_date)).toBe(FIXED_NOW + Math.round(legacy.interval * DAY_MS));
  });
});
