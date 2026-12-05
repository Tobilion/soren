// Phase 9e — a 10k-card deck must start a review in under 500 ms.
//
// Measured: the exact in-memory path the Review button uses
// (`buildStudySessionQueue` + `createStudySession`), with the whole course in
// scope and every card due. SQLite loading happens when the Flashcards window
// opens, not when Review starts, so it is not part of this budget.

import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import type { FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { createStudySession } from '../logic/reviewTransitions';
import { buildStudySessionQueue } from '../logic/session';

const CARD_COUNT = 10_000;
const TOPIC_COUNT = 50;
const RUNS = 30;
const BUDGET_MS = 500;

function buildDeck(now: number, dueCount: number): { nodes: FlashcardNode[]; cards: FlashcardItem[] } {
  const nodes: FlashcardNode[] = [
    { id: 'year', parentId: null, kind: 'year', name: '200 Level', createdAt: now, updatedAt: now },
    { id: 'semester', parentId: 'year', kind: 'semester', name: 'Alpha', createdAt: now, updatedAt: now },
    { id: 'course', parentId: 'semester', kind: 'course', name: 'CSC 301', createdAt: now, updatedAt: now },
  ];
  const cards: FlashcardItem[] = [];
  for (let topic = 0; topic < TOPIC_COUNT; topic += 1) {
    nodes.push({
      id: `topic-${topic}`,
      parentId: 'course',
      kind: 'topic',
      name: `Topic ${topic}`,
      createdAt: now,
      updatedAt: now,
    });
  }
  for (let index = 0; index < CARD_COUNT; index += 1) {
    cards.push({
      id: `card-${index}`,
      topicId: `topic-${index % TOPIC_COUNT}`,
      front: `Question ${index}`,
      back: `Answer ${index}`,
      tags: index % 5 === 0 ? ['exam'] : [],
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      lapses: 0,
      learningStep: 0,
      dueAt: index < dueCount ? now - index * 1000 : now + 86_400_000,
      suspended: false,
      createdAt: now - 86_400_000,
      updatedAt: now - 86_400_000,
    });
  }
  return { nodes, cards };
}

function percentile(sorted: number[], fraction: number): number {
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1);
  return sorted[Math.max(0, index)]!;
}

function measureReviewStart(dueCount: number): { median: number; p95: number; max: number } {
  const now = Date.now();
  const { nodes, cards } = buildDeck(now, dueCount);
  const times: number[] = [];
  const expected = Math.min(40, dueCount);

  for (let run = 0; run < RUNS; run += 1) {
    const started = performance.now();
    const queue = buildStudySessionQueue(nodes, cards, {
      scopeNodeId: 'course',
      cramMode: false,
      leechesOnly: false,
      limit: 40,
      leechThreshold: 5,
      nowMs: now,
    });
    const session = createStudySession({
      scopeNodeId: 'course',
      cramMode: false,
      leechesOnly: false,
      queueIds: queue.map((card) => card.id),
      now,
    });
    times.push(performance.now() - started);
    expect(session.queueIds.length).toBe(expected);
  }

  const sorted = [...times].sort((a, b) => a - b);
  return {
    median: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    max: sorted[sorted.length - 1]!,
  };
}

describe('flashcards 10k review start (Phase 9e)', () => {
  it('starts a 10k-card course review under 500 ms', () => {
    // Two cases: every card due (the queue stops at cap*2) and only 10 due
    // (the scan must visit all 10,000 cards before it finds them).
    const allDue = measureReviewStart(CARD_COUNT);
    const sparseDue = measureReviewStart(10);
    console.log(
      `10k review start (${RUNS} runs) all due: median ${allDue.median.toFixed(2)} ms, p95 ${allDue.p95.toFixed(2)} ms, max ${allDue.max.toFixed(2)} ms; ` +
        `10 due: median ${sparseDue.median.toFixed(2)} ms, p95 ${sparseDue.p95.toFixed(2)} ms, max ${sparseDue.max.toFixed(2)} ms`,
    );
    expect(allDue.max).toBeLessThan(BUDGET_MS);
    expect(sparseDue.max).toBeLessThan(BUDGET_MS);
  });
});
