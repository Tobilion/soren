import type {
  FlashcardItem,
  FlashcardRating,
  FlashcardsSettings,
  ReviewLogEntry,
} from '@/services/flashcards/flashcards.types';
import { sanitizeImageDataUrl } from './session';
import { reviewCardSM2 } from '@/engines/studyflash/sm2';

export interface UndoReviewSnapshot {
  card: FlashcardItem;
  logId: string;
  queue: string[];
  currentIndex: number;
  reviewedCount: number;
  againCount: number;
  goodEasyCount: number;
}

export interface ActiveStudySession {
  scopeNodeId: string | null;
  cramMode: boolean;
  leechesOnly: boolean;
  queueIds: string[];
  currentIndex: number;
  flipped: boolean;
  cardShownAtMs: number;
  startedAtMs: number;
  reviewedCount: number;
  againCount: number;
  goodEasyCount: number;
  finished: boolean;
  lastUndo: UndoReviewSnapshot | null;
}

export function applySessionRating(args: {
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  session: ActiveStudySession;
  settings: FlashcardsSettings;
  rating: FlashcardRating;
  now: number;
}): {
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  session: ActiveStudySession;
  shouldPersist: boolean;
} {
  const { cards, reviewLog, session: sess, settings, rating, now } = args;
  const cardId = sess.queueIds[sess.currentIndex];
  const card = cards.find((c) => c.id === cardId);
  if (!card) {
    return { cards, reviewLog, session: sess, shouldPersist: false };
  }

  // Cram mode persists zero storage writes and leaves card/reviewLog untouched
  if (sess.cramMode) {
    const nextQueue = rating === 0 ? [...sess.queueIds, card.id] : sess.queueIds;
    const nextIdx = sess.currentIndex + 1;
    return {
      cards,
      reviewLog,
      shouldPersist: false,
      session: {
        ...sess,
        queueIds: nextQueue,
        currentIndex: nextIdx,
        flipped: false,
        cardShownAtMs: now,
        reviewedCount: sess.reviewedCount + 1,
        againCount: sess.againCount + (rating === 0 ? 1 : 0),
        goodEasyCount: sess.goodEasyCount + (rating >= 2 ? 1 : 0),
        finished: nextIdx >= nextQueue.length,
        lastUndo: null,
      },
    };
  }

  const outcome = reviewCardSM2(card, rating, {
    nowMs: now,
    leechThreshold: settings.leechThreshold,
    fuzzEnabled: settings.fuzzEnabled,
  });

  const updatedCard: FlashcardItem = {
    ...card,
    easeFactor: outcome.nextEaseFactor,
    intervalDays: outcome.nextIntervalDays,
    repetitions: outcome.nextRepetitions,
    lapses: outcome.nextLapses,
    learningStep: outcome.nextLearningStep,
    dueAt: outcome.nextDueAt,
    updatedAt: now,
  };

  const logEntry: ReviewLogEntry = {
    id: `rev-${now}-${Math.random().toString(36).slice(2, 6)}`,
    cardId: card.id,
    topicId: card.topicId,
    rating,
    timestamp: now,
    elapsedMs: Math.max(0, now - sess.cardShownAtMs),
    prevIntervalDays: card.intervalDays,
    nextIntervalDays: outcome.nextIntervalDays,
    prevEaseFactor: card.easeFactor,
    nextEaseFactor: outcome.nextEaseFactor,
    prevReps: card.repetitions,
    nextReps: outcome.nextRepetitions,
    prevLapses: card.lapses,
  };

  const nextQueue =
    rating === 0 && sess.queueIds.length < 120 ? [...sess.queueIds, card.id] : sess.queueIds;
  const nextIdx = sess.currentIndex + 1;

  return {
    cards: cards.map((c) => (c.id === card.id ? updatedCard : c)),
    reviewLog: [...reviewLog, logEntry],
    shouldPersist: true,
    session: {
      ...sess,
      queueIds: nextQueue,
      currentIndex: nextIdx,
      flipped: false,
      cardShownAtMs: now,
      reviewedCount: sess.reviewedCount + 1,
      againCount: sess.againCount + (rating === 0 ? 1 : 0),
      goodEasyCount: sess.goodEasyCount + (rating >= 2 ? 1 : 0),
      finished: nextIdx >= nextQueue.length,
      lastUndo: {
        card,
        logId: logEntry.id,
        queue: sess.queueIds,
        currentIndex: sess.currentIndex,
        reviewedCount: sess.reviewedCount,
        againCount: sess.againCount,
        goodEasyCount: sess.goodEasyCount,
      },
    },
  };
}

export function applySessionUndo(args: {
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  session: ActiveStudySession;
  now: number;
}): {
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  session: ActiveStudySession;
} | null {
  const undo = args.session.lastUndo;
  if (!undo) return null;
  return {
    cards: args.cards.map((c) => (c.id === undo.card.id ? undo.card : c)),
    reviewLog: args.reviewLog.filter((r) => r.id !== undo.logId),
    session: {
      ...args.session,
      queueIds: undo.queue,
      currentIndex: undo.currentIndex,
      flipped: true,
      cardShownAtMs: args.now,
      reviewedCount: undo.reviewedCount,
      againCount: undo.againCount,
      goodEasyCount: undo.goodEasyCount,
      finished: false,
      lastUndo: null,
    },
  };
}

export function buildFlashcardItem(input: {
  id: string;
  topicId: string;
  front: string;
  back: string;
  tags?: string[];
  frontImageDataUrl?: string;
  backImageDataUrl?: string;
  defaultEf: number;
  now: number;
}): FlashcardItem {
  return {
    id: input.id,
    topicId: input.topicId,
    front: input.front,
    back: input.back,
    frontImageDataUrl: input.frontImageDataUrl,
    backImageDataUrl: input.backImageDataUrl,
    tags: (input.tags ?? []).map((t) => t.trim().replace(/^#/, '')).filter(Boolean),
    easeFactor: input.defaultEf,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    learningStep: 0,
    dueAt: input.now,
    suspended: false,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function mergeCardPatch(
  card: FlashcardItem,
  patch: Partial<Pick<FlashcardItem, 'front' | 'back' | 'topicId' | 'tags' | 'frontImageDataUrl' | 'backImageDataUrl'>>,
  now: number,
): FlashcardItem {
  return {
    ...card,
    front: patch.front !== undefined ? patch.front : card.front,
    back: patch.back !== undefined ? patch.back : card.back,
    topicId: patch.topicId !== undefined ? patch.topicId : card.topicId,
    tags: patch.tags !== undefined ? patch.tags : card.tags,
    frontImageDataUrl:
      patch.frontImageDataUrl !== undefined
        ? sanitizeImageDataUrl(patch.frontImageDataUrl)
        : card.frontImageDataUrl,
    backImageDataUrl:
      patch.backImageDataUrl !== undefined
        ? sanitizeImageDataUrl(patch.backImageDataUrl)
        : card.backImageDataUrl,
    updatedAt: now,
  };
}

export function createStudySession(args: {
  scopeNodeId: string | null;
  cramMode: boolean;
  leechesOnly: boolean;
  queueIds: string[];
  now: number;
}): ActiveStudySession {
  return {
    scopeNodeId: args.scopeNodeId,
    cramMode: args.cramMode,
    leechesOnly: args.leechesOnly,
    queueIds: args.queueIds,
    currentIndex: 0,
    flipped: false,
    cardShownAtMs: args.now,
    startedAtMs: args.now,
    reviewedCount: 0,
    againCount: 0,
    goodEasyCount: 0,
    finished: args.queueIds.length === 0,
    lastUndo: null,
  };
}

