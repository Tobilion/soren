import type { FlashcardItem, FlashcardRating } from '@/services/flashcards/flashcards.types';

/**
 * Shared SM-2 scheduling engine (Phase 9b).
 *
 * Internal ratings are 0..3, matching StudyFlash's POST /review/:cardId
 * (0 = Again, 1 = Hard, 2 = Good, 3 = Easy). The quality map and the
 * scheduling policy intentionally differ from StudyFlash's legacy engine;
 * every divergence is measured by sm2.parity.test.ts and documented in
 * docs/audit/studyflash-SM2-PARITY.md. Do not change one side silently.
 */
export const RATING_TO_QUALITY: Record<FlashcardRating, number> = {
  0: 1,
  1: 3,
  2: 4,
  3: 5,
};

export const MIN_EASE_FACTOR = 1.3;
export const DEFAULT_EASE_FACTOR = 2.5;
export const DEFAULT_LEECH_THRESHOLD = 5;
export const DAY_MS = 24 * 60 * 60 * 1000;

export interface Sm2ReviewOptions {
  nowMs: number;
  leechThreshold?: number;
  fuzzEnabled?: boolean;
  randomFn?: () => number;
}

export interface Sm2ReviewOutcome {
  nextEaseFactor: number;
  nextIntervalDays: number;
  nextRepetitions: number;
  nextLapses: number;
  nextLearningStep: number;
  nextDueAt: number;
  flaggedLeech: boolean;
}

export function roundEase(ef: number): number {
  return Math.round(Math.max(MIN_EASE_FACTOR, ef) * 1000) / 1000;
}

export function isCardMastered(card: Pick<FlashcardItem, 'repetitions' | 'intervalDays'>): boolean {
  return card.repetitions >= 3 && card.intervalDays >= 21;
}

export function isCardLeech(
  card: Pick<FlashcardItem, 'lapses'>,
  leechThreshold = DEFAULT_LEECH_THRESHOLD,
): boolean {
  return card.lapses >= leechThreshold;
}

export function updateEaseFactor(currentEf: number, rating: FlashcardRating): number {
  const q = RATING_TO_QUALITY[rating];
  const delta = 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02);
  return roundEase(Math.max(MIN_EASE_FACTOR, currentEf + delta));
}

function applyOptionalFuzz(
  days: number,
  fuzzEnabled: boolean,
  randomFn: () => number,
): number {
  if (!fuzzEnabled || days < 3) return days;
  const clampedRand = Math.min(1, Math.max(0, randomFn()));
  const factor = 0.95 + clampedRand * 0.1; // +/- 5%
  return Math.max(1, Math.round(days * factor));
}

/**
 * Pure single-source SM-2 transition function. Never mutates inputs or writes storage.
 */
export function reviewCardSM2(
  card: Pick<
    FlashcardItem,
    'easeFactor' | 'intervalDays' | 'repetitions' | 'lapses' | 'learningStep'
  >,
  rating: FlashcardRating,
  opts: Sm2ReviewOptions,
): Sm2ReviewOutcome {
  const leechThreshold = opts.leechThreshold ?? DEFAULT_LEECH_THRESHOLD;
  const fuzzEnabled = opts.fuzzEnabled ?? false;
  const randomFn = opts.randomFn ?? Math.random;

  const baseEf = Math.max(MIN_EASE_FACTOR, card.easeFactor || DEFAULT_EASE_FACTOR);
  const nextEaseFactor = updateEaseFactor(baseEf, rating);

  let nextRepetitions: number;
  let nextLapses = card.lapses;
  let nextLearningStep: number;
  let nextIntervalDays: number;

  if (rating === 0) {
    // Again: enter learning step (<1m -> 10m), reset reps, increment lapses
    nextRepetitions = 0;
    nextLapses = card.lapses + 1;
    nextLearningStep = card.learningStep === 0 ? 1 : 2;
    const mins = nextLearningStep === 1 ? 1 : 10;
    nextIntervalDays = Math.round((mins / 1440) * 10000) / 10000;
  } else if (rating === 1) {
    // Hard
    nextLearningStep = 0;
    if (card.repetitions === 0 || card.intervalDays < 1) {
      nextRepetitions = 1;
      nextIntervalDays = 0.5;
    } else {
      nextRepetitions = card.repetitions + 1;
      const grown = Math.round(card.intervalDays * 1.2);
      nextIntervalDays = Math.max(Math.ceil(card.intervalDays), Math.max(1, grown));
      nextIntervalDays = applyOptionalFuzz(nextIntervalDays, fuzzEnabled, randomFn);
    }
  } else if (rating === 2) {
    // Good
    nextLearningStep = 0;
    if (card.repetitions === 0 || card.learningStep > 0) {
      nextRepetitions = 1;
      nextIntervalDays = Math.max(1, Math.ceil(card.intervalDays >= 1 ? card.intervalDays : 1));
    } else if (card.repetitions === 1) {
      nextRepetitions = 2;
      nextIntervalDays = Math.max(6, Math.ceil(card.intervalDays));
    } else {
      nextRepetitions = card.repetitions + 1;
      const computed = Math.round(card.intervalDays * nextEaseFactor);
      nextIntervalDays = Math.max(Math.ceil(card.intervalDays) + 1, computed);
      nextIntervalDays = applyOptionalFuzz(nextIntervalDays, fuzzEnabled, randomFn);
    }
  } else {
    // Easy (rating === 3)
    nextLearningStep = 0;
    if (card.repetitions === 0 || card.learningStep > 0) {
      nextRepetitions = 1;
      nextIntervalDays = Math.max(4, Math.ceil(card.intervalDays));
    } else if (card.repetitions === 1) {
      nextRepetitions = 2;
      nextIntervalDays = Math.max(8, Math.ceil(card.intervalDays) + 1);
    } else {
      nextRepetitions = card.repetitions + 1;
      const computed = Math.round(card.intervalDays * nextEaseFactor * 1.3);
      nextIntervalDays = Math.max(Math.ceil(card.intervalDays) + 1, computed);
      nextIntervalDays = applyOptionalFuzz(nextIntervalDays, fuzzEnabled, randomFn);
    }
  }

  return {
    nextEaseFactor,
    nextIntervalDays,
    nextRepetitions,
    nextLapses,
    nextLearningStep,
    nextDueAt: opts.nowMs + Math.round(nextIntervalDays * DAY_MS),
    flaggedLeech: nextLapses >= leechThreshold,
  };
}

export function previewNextIntervals(
  card: Pick<
    FlashcardItem,
    'easeFactor' | 'intervalDays' | 'repetitions' | 'lapses' | 'learningStep'
  >,
  opts: Omit<Sm2ReviewOptions, 'fuzzEnabled' | 'randomFn'> & { fuzzEnabled?: boolean },
): Record<FlashcardRating, { intervalDays: number; label: string }> {
  const result = {} as Record<FlashcardRating, { intervalDays: number; label: string }>;
  for (const rating of [0, 1, 2, 3] as const) {
    const out = reviewCardSM2(card, rating, {
      nowMs: opts.nowMs,
      leechThreshold: opts.leechThreshold,
      fuzzEnabled: false,
    });
    result[rating] = {
      intervalDays: out.nextIntervalDays,
      label: formatIntervalLabel(out.nextIntervalDays, rating === 0 && out.nextLearningStep === 1),
    };
  }
  return result;
}

export function formatIntervalLabel(days: number, showUnderMin = false): string {
  if (showUnderMin || days <= 1 / 1440) return '<1m';
  if (days < 1) {
    const mins = Math.round(days * 1440);
    if (mins < 60) return `${Math.max(1, mins)}m`;
    const hours = Math.round(mins / 60);
    return `${hours}h`;
  }
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round((days / 30) * 10) / 10}mo`;
  return `${Math.round((days / 365) * 10) / 10}y`;
}
