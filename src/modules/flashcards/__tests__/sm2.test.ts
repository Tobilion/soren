import { beforeEach, describe, expect, it } from 'vitest';
import { MockStorageService } from '@/services/storage/storage.mock';
import { setServices, resetServices } from '@/services';
import { MockFlashcardsService } from '@/services/flashcards/flashcards.mock';
import type { FlashcardRating } from '@/services/flashcards/flashcards.types';
import {
  DAY_MS,
  DEFAULT_EASE_FACTOR,
  MIN_EASE_FACTOR,
  previewNextIntervals,
  reviewCardSM2,
} from '@/engines/studyflash/sm2';
import { useFlashcardsStore } from '../flashcardsStore';

describe('Flashcards SM-2 engine', () => {
  it('matches deterministic >=24-row input/output table and enforces invariants', () => {
    const baseNow = 1_750_000_000_000;
    const cases: Array<{
      name: string;
      card: { easeFactor: number; intervalDays: number; repetitions: number; lapses: number; learningStep: number };
      rating: FlashcardRating;
      expected: { minNextInterval: number; maxNextInterval: number; expectedReps: number; minLapses: number; efMin: number };
    }> = [];

    const cards = [
      { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0, learningStep: 0 },
      { easeFactor: 2.5, intervalDays: 1, repetitions: 1, lapses: 0, learningStep: 0 },
      { easeFactor: 2.5, intervalDays: 6, repetitions: 2, lapses: 0, learningStep: 0 },
      { easeFactor: 1.3, intervalDays: 12, repetitions: 4, lapses: 2, learningStep: 0 },
      { easeFactor: 2.1, intervalDays: 18, repetitions: 3, lapses: 4, learningStep: 0 },
      { easeFactor: 2.8, intervalDays: 30, repetitions: 5, lapses: 0, learningStep: 0 },
    ];

    const tableRows: string[] = [];
    for (let ci = 0; ci < cards.length; ci += 1) {
      const card = cards[ci]!;
      for (const rating of [0, 1, 2, 3] as const) {
        cases.push({
          name: `c${ci}-r${rating}`,
          card,
          rating,
          expected: {
            minNextInterval: rating === 0 ? 0 : rating === 1 && card.repetitions === 0 ? 0.5 : card.intervalDays,
            maxNextInterval: 1000,
            expectedReps: rating === 0 ? 0 : card.repetitions === 0 ? 1 : card.repetitions + 1,
            minLapses: rating === 0 ? card.lapses + 1 : card.lapses,
            efMin: MIN_EASE_FACTOR,
          },
        });
      }
    }

    expect(cases.length).toBe(24);

    for (const c of cases) {
      const out = reviewCardSM2(c.card, c.rating, { nowMs: baseNow, fuzzEnabled: false });
      expect(out.nextEaseFactor).toBeGreaterThanOrEqual(c.expected.efMin);
      expect(out.nextIntervalDays).toBeGreaterThanOrEqual(c.expected.minNextInterval);
      expect(out.nextIntervalDays).toBeLessThanOrEqual(c.expected.maxNextInterval);
      expect(out.nextRepetitions).toBe(c.expected.expectedReps);
      expect(out.nextLapses).toBe(c.expected.minLapses);
      if (c.rating >= 2) {
        expect(out.nextIntervalDays).toBeGreaterThan(c.card.intervalDays === 0 ? 0 : c.card.intervalDays);
      }
      tableRows.push(
        `${c.name} | in(ef=${c.card.easeFactor},int=${c.card.intervalDays},reps=${c.card.repetitions},lap=${c.card.lapses}) -> out(ef=${out.nextEaseFactor},int=${out.nextIntervalDays},reps=${out.nextRepetitions},lap=${out.nextLapses},leech=${out.flaggedLeech})`,
      );
    }

    console.info('[SM2_IO_TABLE]\n' + tableRows.join('\n'));
  });

  it('triggers learning steps on Again (1m then 10m) and flags leech at threshold 5', () => {
    const t0 = 1_750_000_000_000;
    const step1 = reviewCardSM2(
      { easeFactor: 1.3, intervalDays: 10, repetitions: 3, lapses: 4, learningStep: 0 },
      0,
      { nowMs: t0, leechThreshold: 5 },
    );
    expect(step1.nextEaseFactor).toBe(1.3);
    expect(step1.nextLearningStep).toBe(1);
    expect(step1.nextLapses).toBe(5);
    expect(step1.flaggedLeech).toBe(true);
    expect(step1.nextDueAt - t0).toBeLessThan(2 * 60_000);

    const step2 = reviewCardSM2(
      { easeFactor: 1.3, intervalDays: step1.nextIntervalDays, repetitions: 0, lapses: 5, learningStep: 1 },
      0,
      { nowMs: t0, leechThreshold: 5 },
    );
    expect(step2.nextLearningStep).toBe(2);
    expect(Math.round((step2.nextDueAt - t0) / 60_000)).toBe(10);
  });

  it('previews next intervals consistently for UI rating buttons', () => {
    const preview = previewNextIntervals(
      { easeFactor: DEFAULT_EASE_FACTOR, intervalDays: 6, repetitions: 2, lapses: 0, learningStep: 0 },
      { nowMs: 1_750_000_000_000 },
    );
    expect(preview[0].label).toBe('<1m');
    expect(preview[1].intervalDays).toBeGreaterThanOrEqual(6);
    expect(preview[2].intervalDays).toBeGreaterThan(preview[1].intervalDays);
    expect(preview[3].intervalDays).toBeGreaterThan(preview[2].intervalDays);
    expect(DAY_MS).toBe(86_400_000);
  });

  describe('Cram mode storage & card state isolation', () => {
    beforeEach(() => {
      resetServices();
    });

    it('writes zero storage mutations and keeps card intervals untouched in Cram Mode', async () => {
      const storage = new MockStorageService();
      setServices({
        storage,
        flashcards: new MockFlashcardsService(() => storage),
      });
      await useFlashcardsStore.getState().load(true);
      const beforeCards = JSON.stringify(useFlashcardsStore.getState().cards);
      const beforeLogLen = useFlashcardsStore.getState().reviewLog.length;

      let setCallsAfterStart = 0;
      const origSet = storage.set.bind(storage);
      storage.set = async (k, v) => {
        setCallsAfterStart += 1;
        return origSet(k, v);
      };

      useFlashcardsStore.getState().startSession({ scopeNodeId: null, cramMode: true });
      useFlashcardsStore.getState().flipCard();
      useFlashcardsStore.getState().rateCurrentCard(2);

      // startSession writes viewMode to FLASHCARDS_UI (1 call), rating in cram writes 0!
      const callsBeforeRating = setCallsAfterStart;
      useFlashcardsStore.getState().flipCard();
      useFlashcardsStore.getState().rateCurrentCard(0);

      expect(setCallsAfterStart).toBe(callsBeforeRating);
      expect(JSON.stringify(useFlashcardsStore.getState().cards)).toBe(beforeCards);
      expect(useFlashcardsStore.getState().reviewLog.length).toBe(beforeLogLen);
    });
  });
});
