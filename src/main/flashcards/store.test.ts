import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { FlashcardsSnapshot } from '@/services/flashcards/flashcards.types';
import type { StudyFlashReadResult } from '@/engines/studyflash/import/types';
import { EMPTY_COUNTS } from '@/engines/studyflash/import/types';
import { createFlashcardsTableStore } from './store';

const dirs: string[] = [];
const stores: SqliteStore[] = [];

function openStore(): { store: SqliteStore; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-fc-store-'));
  dirs.push(dir);
  const file = path.join(dir, 'soren.db');
  const store = SqliteStore.open(file);
  stores.push(store);
  return { store, file };
}

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

function readResult(): StudyFlashReadResult {
  const now = Date.UTC(2026, 0, 15);
  return {
    nodes: [
      { id: 'sf-year-1', parentId: null, kind: 'year', name: '100 Level', createdAt: now, updatedAt: now },
      { id: 'sf-semester-1', parentId: 'sf-year-1', kind: 'semester', name: 'Alpha', createdAt: now, updatedAt: now },
      { id: 'sf-course-1', parentId: 'sf-semester-1', kind: 'course', name: 'CSC 101', createdAt: now, updatedAt: now },
      { id: 'sf-topic-1', parentId: 'sf-course-1', kind: 'topic', name: 'Algorithms', createdAt: now, updatedAt: now },
    ],
    cards: [
      {
        id: 'sf-card-1',
        topicId: 'sf-topic-1',
        front: 'What is 2 + 2?',
        back: '4',
        tags: ['math'],
        easeFactor: 2.5,
        intervalDays: 6,
        repetitions: 2,
        lapses: 1,
        learningStep: 0,
        dueAt: now,
        suspended: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    reviewLog: [
      {
        id: 'sf-review-1',
        cardId: 'sf-card-1',
        topicId: 'sf-topic-1',
        rating: 2,
        timestamp: now,
        elapsedMs: 0,
        prevIntervalDays: 1,
        nextIntervalDays: 6,
        prevEaseFactor: 2.5,
        nextEaseFactor: 2.5,
        prevReps: 1,
        nextReps: 2,
        prevLapses: 0,
      },
    ],
    settings: { leechThreshold: 5, fuzzEnabled: false },
    legacySessions: [{ id: 'sf-session-1', rawJson: '{"duration_min":25}' }],
    counts: { ...EMPTY_COUNTS },
    mapped: { ...EMPTY_COUNTS },
    anomalies: [],
    duplicates: [],
    unknownColumns: {},
    canImport: true,
    sampleCardIds: ['sf-card-1'],
  };
}

describe('Flashcards table store', () => {
  it('imports deterministically and a second import adds nothing', () => {
    const { store } = openStore();
    const table = createFlashcardsTableStore(store);

    const first = table.applyImport(readResult());
    expect(first.inserted).toMatchObject({
      years: 1,
      semesters: 1,
      courses: 1,
      topics: 1,
      cards: 1,
      reviews: 1,
      sessions: 1,
      tags: 1,
    });
    expect(first.skippedExisting).toBe(0);

    const afterFirst = table.loadAll();
    expect(afterFirst.nodes).toHaveLength(4);
    expect(afterFirst.cards).toHaveLength(1);
    expect(afterFirst.reviewLog).toHaveLength(1);
    expect(table.countLegacySessions()).toBe(1);

    const second = table.applyImport(readResult());
    expect(second.inserted).toEqual(EMPTY_COUNTS);
    expect(second.skippedExisting).toBe(7); // 4 nodes + 1 card + 1 review + 1 session

    const afterSecond = table.loadAll();
    expect(afterSecond.nodes).toHaveLength(4);
    expect(afterSecond.cards).toHaveLength(1);
    expect(afterSecond.reviewLog).toHaveLength(1);
    expect(table.countLegacySessions()).toBe(1);
  });

  it('round-trips a saved snapshot across reopen', () => {
    const { store, file } = openStore();
    const table = createFlashcardsTableStore(store);
    const snapshot: FlashcardsSnapshot = {
      version: 1,
      nodes: [{ id: 'n1', parentId: null, kind: 'topic', name: 'Topic', createdAt: 1, updatedAt: 2 }],
      cards: [
        {
          id: 'c1',
          topicId: 'n1',
          front: 'Front',
          back: 'Back',
          tags: ['tag'],
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          lapses: 0,
          learningStep: 0,
          dueAt: 3,
          suspended: false,
          createdAt: 1,
          updatedAt: 2,
        },
      ],
      reviewLog: [],
      settings: { leechThreshold: 7, fuzzEnabled: true },
    };
    table.saveAll(snapshot);
    store.close();
    stores.splice(stores.indexOf(store), 1);

    const reopened = SqliteStore.open(file);
    stores.push(reopened);
    const loaded = createFlashcardsTableStore(reopened).loadAll();
    expect(loaded).toEqual(snapshot);
  });

  it('rolls back a failed save and keeps the previous snapshot', () => {
    const { store } = openStore();
    const table = createFlashcardsTableStore(store);
    table.saveAll({
      version: 1,
      nodes: [{ id: 'n1', parentId: null, kind: 'topic', name: 'Keep', createdAt: 1, updatedAt: 1 }],
      cards: [],
      reviewLog: [],
      settings: { leechThreshold: 5, fuzzEnabled: false },
    });

    expect(() =>
      table.saveAll({
        version: 1,
        nodes: [
          { id: 'duplicate', parentId: null, kind: 'topic', name: 'A', createdAt: 1, updatedAt: 1 },
          { id: 'duplicate', parentId: null, kind: 'topic', name: 'B', createdAt: 1, updatedAt: 1 },
        ],
        cards: [],
        reviewLog: [],
        settings: { leechThreshold: 5, fuzzEnabled: false },
      }),
    ).toThrow();

    expect(table.loadAll().nodes.map((node) => node.name)).toEqual(['Keep']);
  });
});
