import { err, ok, type Result, type StorageService } from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import {
  FlashcardsSnapshotSchema,
  type FlashcardItem,
  type FlashcardNode,
  type FlashcardsService,
  type FlashcardsSnapshot,
  type ReviewLogEntry,
} from './flashcards.types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createSeedFlashcardsSnapshot(now = Date.now()): FlashcardsSnapshot {
  const nodes: FlashcardNode[] = [
    { id: 'node-y2', parentId: null, kind: 'year', name: '200 Level (Year 2)', createdAt: now, updatedAt: now },
    { id: 'node-sem1', parentId: 'node-y2', kind: 'semester', name: 'Alpha Semester', createdAt: now, updatedAt: now },
    { id: 'node-csc301', parentId: 'node-sem1', kind: 'course', name: 'CSC 301 Data Structures', createdAt: now, updatedAt: now },
    { id: 'node-csc304', parentId: 'node-sem1', kind: 'course', name: 'CSC 304 Operating Systems', createdAt: now, updatedAt: now },
    { id: 'node-avl', parentId: 'node-csc301', kind: 'topic', name: 'Trees & Big-O', createdAt: now, updatedAt: now },
    { id: 'node-graphs', parentId: 'node-csc301', kind: 'topic', name: 'Graph Traversals', createdAt: now, updatedAt: now },
    { id: 'node-os', parentId: 'node-csc304', kind: 'topic', name: 'CPU Scheduling & Locks', createdAt: now, updatedAt: now },
    { id: 'node-quick', parentId: null, kind: 'topic', name: 'Quick Drill (Standalone Topic)', createdAt: now, updatedAt: now },
  ];

  const makeCard = (
    id: string,
    topicId: string,
    front: string,
    back: string,
    tags: string[],
    overrides: Partial<FlashcardItem> = {},
  ): FlashcardItem => ({
    id,
    topicId,
    front,
    back,
    tags,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    learningStep: 0,
    dueAt: now - 60_000,
    suspended: false,
    createdAt: now - 7 * DAY_MS,
    updatedAt: now - DAY_MS,
    ...overrides,
  });

  const cards: FlashcardItem[] = [
    makeCard('fc-bigo-nested', 'node-avl', 'Big-O of nested loops?', '`O(n^2)` — outer loop runs `n` times and inner loop runs `n` times per iteration.', ['complexity', 'csc301'], { easeFactor: 2.5, intervalDays: 3, repetitions: 2, dueAt: now - 30_000 }),
    makeCard('fc-avl-balance', 'node-avl', 'AVL tree balance factor invariant?', 'For every node `v`, `height(left(v)) - height(right(v))` is in `{-1, 0, +1}`, keeping search `O(log n)`.', ['trees', 'avl'], { easeFactor: 2.6, intervalDays: 24, repetitions: 4, dueAt: now + 5 * DAY_MS }),
    makeCard('fc-rb-height', 'node-avl', 'Max height of a Red-Black tree with `n` internal nodes?', 'At most `2 * log2(n + 1)` because no path can have more than twice as many nodes as the shortest black-height path.', ['trees'], { easeFactor: 2.36, intervalDays: 6, repetitions: 2, dueAt: now - 15_000 }),
    makeCard('fc-bfs-queue', 'node-graphs', 'What data structure drives BFS shortest paths on unweighted graphs?', 'A FIFO queue (`O(V + E)` adjacency list time).', ['graphs'], { easeFactor: 2.6, intervalDays: 28, repetitions: 4, dueAt: now + 10 * DAY_MS }),
    makeCard('fc-dijkstra-neg', 'node-graphs', 'Why does Dijkstra fail with negative edge weights?', 'Greedy vertex finalization assumes path costs only increase as edges are added; use Bellman-Ford (`O(VE)`) instead.', ['graphs', 'leech-watch'], { easeFactor: 1.5, intervalDays: 1, repetitions: 1, lapses: 4, dueAt: now - 120_000 }),
    makeCard('fc-deadlock-4', 'node-os', 'List the 4 Coffman conditions required for deadlock.', 'Mutual exclusion, Hold and wait, No preemption, and Circular wait.', ['os', 'concurrency'], { easeFactor: 2.2, intervalDays: 2, repetitions: 1, lapses: 1, dueAt: now - 40_000 }),
    makeCard('fc-mutex-sem', 'node-os', 'Key ownership difference between a mutex and a counting semaphore?', 'A mutex has **strict thread ownership** (only the locker unlocks); a semaphore is a signaling counter any thread may signal.', ['os'], { easeFactor: 2.5, intervalDays: 0, repetitions: 0, dueAt: now - 10_000 }),
    makeCard('fc-sm2-floor', 'node-quick', 'Minimum Ease Factor (EF) in SM-2 spaced repetition?', '`1.30` — lower values cause interval collapse.', ['srs'], { easeFactor: 2.5, intervalDays: 0, repetitions: 0, dueAt: now - 5_000 }),
  ];

  // Seed 14-day review history so Activity heatmap & streak immediately look meaningful
  const reviewLog: ReviewLogEntry[] = [];
  for (let d = 13; d >= 0; d -= 1) {
    const count = d % 3 === 0 ? 4 : d % 2 === 0 ? 2 : 1;
    for (let j = 0; j < count; j += 1) {
      reviewLog.push({
        id: `rev-seed-${d}-${j}`,
        cardId: cards[(d + j) % cards.length]!.id,
        topicId: cards[(d + j) % cards.length]!.topicId,
        rating: j === 0 ? 2 : 3,
        timestamp: now - d * DAY_MS - j * 120_000,
        elapsedMs: 4200,
        prevIntervalDays: 1,
        nextIntervalDays: 4,
        prevEaseFactor: 2.5,
        nextEaseFactor: 2.5,
        prevReps: 1,
        nextReps: 2,
        prevLapses: 0,
      });
    }
  }

  return {
    version: 1,
    nodes,
    cards,
    reviewLog,
    settings: { leechThreshold: 5, fuzzEnabled: false },
  };
}

export class MockFlashcardsService implements FlashcardsService {
  constructor(private readonly getStorage: () => StorageService) {}

  async loadAll(): Promise<Result<FlashcardsSnapshot>> {
    const controls = getMockControls();
    if (controls.flashcardsFaultMode === 'loading') {
      for (let i = 0; i < 40; i += 1) {
        if (getMockControls().flashcardsFaultMode !== 'loading') break;
        await new Promise((r) => setTimeout(r, 150));
      }
    } else if (controls.slowStorageMs > 0) {
      await new Promise((r) => setTimeout(r, controls.slowStorageMs));
    }

    const mode = getMockControls().flashcardsFaultMode;
    if (mode === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Could not load flashcards database (injected Mock error).',
        details: 'MockFlashcardsService: faultMode=error. Reset in Developer controls and click Retry.',
        retryable: true,
      });
    }
    if (mode === 'empty') {
      return ok({
        version: 1,
        nodes: [],
        cards: [],
        reviewLog: [],
        settings: { leechThreshold: 5, fuzzEnabled: false },
      });
    }

    const res = await this.getStorage().get<unknown>(STORAGE_KEYS.FLASHCARDS);
    if (!res.ok) return err(res.error);
    if (res.value === null) {
      return ok(createSeedFlashcardsSnapshot());
    }
    const parsed = FlashcardsSnapshotSchema.safeParse(res.value);
    if (!parsed.success) {
      return err({
        code: 'INVALID',
        message: 'Saved flashcards payload was invalid.',
        retryable: true,
      });
    }
    return ok(parsed.data);
  }

  async saveAll(snapshot: FlashcardsSnapshot): Promise<Result<void>> {
    if (getMockControls().flashcardsFaultMode === 'fail-save') {
      return err({
        code: 'DENIED',
        message: 'Flashcards storage write rejected (simulated save failure).',
        retryable: true,
      });
    }
    return this.getStorage().set(STORAGE_KEYS.FLASHCARDS, snapshot);
  }

  // StudyFlash import needs filesystem access, which the browser preview does not
  // have. The desktop service (RealFlashcardsService) implements the real flow.
  async pickStudyFlashImport(): Promise<Result<null>> {
    return ok(null);
  }

  async confirmStudyFlashImport(_token: string): Promise<Result<never>> {
    return err({
      code: 'NOT_FOUND',
      message: 'StudyFlash import is available only in the Soren desktop app.',
      retryable: false,
    });
  }

  async cancelStudyFlashImport(): Promise<Result<boolean>> {
    return ok(false);
  }
}
