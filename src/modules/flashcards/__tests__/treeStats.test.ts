import { describe, expect, it } from 'vitest';
import type { FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { buildStudySessionQueue } from '../logic/session';
import { DAY_MS } from '@/engines/studyflash/sm2';
import { build26WeekHeatmap, computeStudyStreak, toLocalDateKey } from '../logic/stats';
import {
  canMoveNode,
  computeCourseMasteryBars,
  computeDeleteNodePlan,
  getBreadcrumbPath,
} from '../logic/tree';

describe('Flashcards hierarchy, stats & 10,000-card performance', () => {
  const now = new Date(2026, 2, 15, 14, 0, 0).getTime();

  const nodes: FlashcardNode[] = [
    { id: 'y2', parentId: null, kind: 'year', name: 'Year 2', createdAt: now, updatedAt: now },
    { id: 's1', parentId: 'y2', kind: 'semester', name: 'Sem 1', createdAt: now, updatedAt: now },
    { id: 'c1', parentId: 's1', kind: 'course', name: 'CSC 301', createdAt: now, updatedAt: now },
    { id: 't1', parentId: 'c1', kind: 'topic', name: 'Trees', createdAt: now, updatedAt: now },
    { id: 't2', parentId: 'c1', kind: 'topic', name: 'Graphs', createdAt: now, updatedAt: now },
  ];

  const makeCard = (id: string, topicId: string, reps: number, intervalDays: number, dueOffset = 0): FlashcardItem => ({
    id,
    topicId,
    front: `Q ${id}`,
    back: `A ${id}`,
    tags: [],
    easeFactor: 2.5,
    intervalDays,
    repetitions: reps,
    lapses: 0,
    learningStep: 0,
    dueAt: now + dueOffset,
    suspended: false,
    createdAt: now,
    updatedAt: now,
  });

  it('builds breadcrumbs, guards cyclic moves, computes cascade delete count & course mastery', () => {
    expect(getBreadcrumbPath(nodes, 't1').map((n) => n.name)).toEqual(['Year 2', 'Sem 1', 'CSC 301', 'Trees']);
    expect(canMoveNode(nodes, 'y2', 'c1')).toBe(false);
    expect(canMoveNode(nodes, 't1', 'c1')).toBe(true);
    expect(canMoveNode(nodes, 's1', 't1')).toBe(false);

    const cards = [
      makeCard('a', 't1', 3, 25), // mastered
      makeCard('b', 't2', 2, 6),
    ];
    const plan = computeDeleteNodePlan(nodes, cards, 'c1');
    expect(plan.removedNodeIds.has('t1')).toBe(true);
    expect(plan.removedNodeIds.has('t2')).toBe(true);
    expect(plan.removedCardCount).toBe(2);

    const bars = computeCourseMasteryBars(nodes, cards);
    expect(bars[0]).toMatchObject({ name: 'CSC 301', masteredCards: 1, totalCards: 2, percent: 50 });
  });

  it('counts streak days with >=1 review OR >=10 focus minutes and produces 182 heatmap days', () => {
    const todayKey = toLocalDateKey(now);
    const yestKey = toLocalDateKey(now - DAY_MS);
    const twoDaysAgoKey = toLocalDateKey(now - 2 * DAY_MS);

    const log = [
      { timestamp: now - 10_000 }, // today: 1 review
      { timestamp: now - 2 * DAY_MS + 10_000 }, // 2 days ago: 1 review
    ];
    const focusMap = {
      [todayKey]: 0,
      [yestKey]: 10, // counts via >=10 focus minutes!
      [twoDaysAgoKey]: 5,
    };

    expect(computeStudyStreak(log, focusMap, now)).toBe(3);

    const heatmap = build26WeekHeatmap(log, focusMap, now);
    expect(heatmap).toHaveLength(182);
    expect(heatmap[heatmap.length - 1]!.dateKey).toBe(todayKey);
  });

  it('starts study session across 10,000 cards well under 300ms', () => {
    const bulk: FlashcardItem[] = Array.from({ length: 10_000 }, (_, i) =>
      makeCard(`c-${i}`, i % 2 === 0 ? 't1' : 't2', 1, 2, i % 10 === 0 ? -1000 : DAY_MS),
    );
    const t0 = performance.now();
    const queue = buildStudySessionQueue(nodes, bulk, {
      scopeNodeId: 'c1',
      cramMode: false,
      leechesOnly: false,
      limit: 40,
      nowMs: now,
    });
    const elapsed = performance.now() - t0;
    expect(queue.length).toBe(40);
    expect(elapsed).toBeLessThan(300);
  });
});
