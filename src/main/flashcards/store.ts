// Phase 9c/9d — SQLite persistence for the real Flashcards service.
//
// The snapshot interface stays unchanged: loadAll() assembles it from normalized
// tables and saveAll() replaces those tables in one transaction. StudyFlash
// imports use deterministic `sf-*` ids, so re-running an import only counts
// rows that already exist and never duplicates them.

import { SqliteStore } from '@/core/storage/sqliteStore';
import type {
  FlashcardItem,
  FlashcardNode,
  FlashcardsSnapshot,
  ReviewLogEntry,
} from '@/services/flashcards/flashcards.types';
import type { StudyFlashReadResult } from '@/engines/studyflash/import/types';
import { EMPTY_COUNTS } from '@/engines/studyflash/import/types';
import type {
  FlashcardsImportCounts,
} from '@/contract/flashcardsImport';

export const FLASHCARDS_MIGRATION_VERSION = 4;

const MIGRATION = {
  version: FLASHCARDS_MIGRATION_VERSION,
  name: 'create-flashcards-tables',
  sql: `
    CREATE TABLE IF NOT EXISTS flashcards_nodes (
      id TEXT PRIMARY KEY,
      parent_id TEXT,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_cards (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      front_image_data_url TEXT,
      back_image_data_url TEXT,
      tags_json TEXT NOT NULL,
      ease_factor REAL NOT NULL,
      interval_days REAL NOT NULL,
      repetitions INTEGER NOT NULL,
      lapses INTEGER NOT NULL,
      learning_step INTEGER NOT NULL,
      due_at INTEGER NOT NULL,
      suspended INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_reviews (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      elapsed_ms INTEGER NOT NULL,
      prev_interval_days REAL NOT NULL,
      next_interval_days REAL NOT NULL,
      prev_ease_factor REAL NOT NULL,
      next_ease_factor REAL NOT NULL,
      prev_reps INTEGER NOT NULL,
      next_reps INTEGER NOT NULL,
      prev_lapses INTEGER NOT NULL,
      legacy_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      leech_threshold INTEGER NOT NULL,
      fuzz_enabled INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS flashcards_legacy_sessions (
      id TEXT PRIMARY KEY,
      raw_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_flashcards_cards_topic ON flashcards_cards(topic_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_cards_due ON flashcards_cards(due_at);
    CREATE INDEX IF NOT EXISTS idx_flashcards_reviews_card ON flashcards_reviews(card_id);
    CREATE INDEX IF NOT EXISTS idx_flashcards_reviews_time ON flashcards_reviews(timestamp);
  `,
};

interface NodeRow {
  id: string;
  parent_id: string | null;
  kind: FlashcardNode['kind'];
  name: string;
  created_at: number;
  updated_at: number;
  legacy_json: string | null;
}

interface CardRow {
  id: string;
  topic_id: string;
  front: string;
  back: string;
  front_image_data_url: string | null;
  back_image_data_url: string | null;
  tags_json: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  learning_step: number;
  due_at: number;
  suspended: number;
  created_at: number;
  updated_at: number;
  legacy_json: string | null;
}

interface ReviewRow {
  id: string;
  card_id: string;
  topic_id: string;
  rating: number;
  timestamp: number;
  elapsed_ms: number;
  prev_interval_days: number;
  next_interval_days: number;
  prev_ease_factor: number;
  next_ease_factor: number;
  prev_reps: number;
  next_reps: number;
  prev_lapses: number;
  legacy_json: string | null;
}

export interface FlashcardsTableStore {
  loadAll(): FlashcardsSnapshot;
  saveAll(snapshot: FlashcardsSnapshot): void;
  /** Merge a reviewed import and write it with its legacy sessions in one transaction. */
  applyImport(result: StudyFlashReadResult): { inserted: FlashcardsImportCounts; skippedExisting: number };
  /** Legacy sessions are stored for traceability but are not part of the UI snapshot. */
  countLegacySessions(): number;
}

function optional(value: string | null): string | undefined {
  return value ?? undefined;
}

function parseTags(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === 'string') : [];
  } catch {
    return [];
  }
}

function toNode(row: NodeRow): FlashcardNode {
  return {
    id: row.id,
    parentId: row.parent_id,
    kind: row.kind,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    legacyJson: optional(row.legacy_json),
  };
}

function toCard(row: CardRow): FlashcardItem {
  return {
    id: row.id,
    topicId: row.topic_id,
    front: row.front,
    back: row.back,
    frontImageDataUrl: optional(row.front_image_data_url),
    backImageDataUrl: optional(row.back_image_data_url),
    tags: parseTags(row.tags_json),
    easeFactor: row.ease_factor,
    intervalDays: row.interval_days,
    repetitions: row.repetitions,
    lapses: row.lapses,
    learningStep: row.learning_step,
    dueAt: row.due_at,
    suspended: row.suspended === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    legacyJson: optional(row.legacy_json),
  };
}

function toReview(row: ReviewRow): ReviewLogEntry {
  return {
    id: row.id,
    cardId: row.card_id,
    topicId: row.topic_id,
    rating: row.rating as ReviewLogEntry['rating'],
    timestamp: row.timestamp,
    elapsedMs: row.elapsed_ms,
    prevIntervalDays: row.prev_interval_days,
    nextIntervalDays: row.next_interval_days,
    prevEaseFactor: row.prev_ease_factor,
    nextEaseFactor: row.next_ease_factor,
    prevReps: row.prev_reps,
    nextReps: row.next_reps,
    prevLapses: row.prev_lapses,
    legacyJson: optional(row.legacy_json),
  };
}

function transaction<T>(store: SqliteStore, fn: () => T): T {
  store.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    store.exec('COMMIT');
    return value;
  } catch (error) {
    try {
      store.exec('ROLLBACK');
    } catch {
      // The original error is the one worth reporting; rollback may already
      // have happened inside SQLite.
    }
    throw error;
  }
}

function writeSnapshot(store: SqliteStore, snapshot: FlashcardsSnapshot): void {
  store.run('DELETE FROM flashcards_nodes');
  store.run('DELETE FROM flashcards_cards');
  store.run('DELETE FROM flashcards_reviews');

  const insertNode = store.prepare(
    'INSERT INTO flashcards_nodes (id, parent_id, kind, name, created_at, updated_at, legacy_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  for (const node of snapshot.nodes) {
    insertNode.run(node.id, node.parentId, node.kind, node.name, node.createdAt, node.updatedAt, node.legacyJson ?? null);
  }

  const insertCard = store.prepare(
    'INSERT INTO flashcards_cards (id, topic_id, front, back, front_image_data_url, back_image_data_url, tags_json, ease_factor, interval_days, repetitions, lapses, learning_step, due_at, suspended, created_at, updated_at, legacy_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const card of snapshot.cards) {
    insertCard.run(
      card.id,
      card.topicId,
      card.front,
      card.back,
      card.frontImageDataUrl ?? null,
      card.backImageDataUrl ?? null,
      JSON.stringify(card.tags),
      card.easeFactor,
      card.intervalDays,
      card.repetitions,
      card.lapses,
      card.learningStep,
      card.dueAt,
      card.suspended ? 1 : 0,
      card.createdAt,
      card.updatedAt,
      card.legacyJson ?? null,
    );
  }

  const insertReview = store.prepare(
    'INSERT INTO flashcards_reviews (id, card_id, topic_id, rating, timestamp, elapsed_ms, prev_interval_days, next_interval_days, prev_ease_factor, next_ease_factor, prev_reps, next_reps, prev_lapses, legacy_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const review of snapshot.reviewLog) {
    insertReview.run(
      review.id,
      review.cardId,
      review.topicId,
      review.rating,
      review.timestamp,
      review.elapsedMs,
      review.prevIntervalDays,
      review.nextIntervalDays,
      review.prevEaseFactor,
      review.nextEaseFactor,
      review.prevReps,
      review.nextReps,
      review.prevLapses,
      review.legacyJson ?? null,
    );
  }

  store.run(
    'INSERT INTO flashcards_settings (id, leech_threshold, fuzz_enabled) VALUES (1, ?, ?) ' +
      'ON CONFLICT(id) DO UPDATE SET leech_threshold = excluded.leech_threshold, fuzz_enabled = excluded.fuzz_enabled',
    [snapshot.settings.leechThreshold, snapshot.settings.fuzzEnabled ? 1 : 0],
  );
}

function kindKey(kind: FlashcardNode['kind']): keyof FlashcardsImportCounts {
  if (kind === 'year') return 'years';
  if (kind === 'semester') return 'semesters';
  if (kind === 'course') return 'courses';
  return 'topics';
}

function loadLegacySessionRows(store: SqliteStore): Array<{ id: string; rawJson: string }> {
  return store.all<{ id: string; rawJson: string }>(
    'SELECT id, raw_json AS rawJson FROM flashcards_legacy_sessions ORDER BY id',
  );
}

export function createFlashcardsTableStore(store: SqliteStore): FlashcardsTableStore {
  store.migrate([MIGRATION]);

  function loadAll(): FlashcardsSnapshot {
    const settings =
      store.get<{ leech_threshold: number; fuzz_enabled: number }>(
        'SELECT leech_threshold, fuzz_enabled FROM flashcards_settings WHERE id = 1',
      ) ?? { leech_threshold: 5, fuzz_enabled: 0 };
    return {
      version: 1,
      nodes: store.all<NodeRow>('SELECT * FROM flashcards_nodes ORDER BY rowid').map(toNode),
      cards: store.all<CardRow>('SELECT * FROM flashcards_cards ORDER BY rowid').map(toCard),
      reviewLog: store.all<ReviewRow>('SELECT * FROM flashcards_reviews ORDER BY timestamp, rowid').map(toReview),
      settings: {
        leechThreshold: settings.leech_threshold,
        fuzzEnabled: settings.fuzz_enabled === 1,
      },
    };
  }

  function saveAll(snapshot: FlashcardsSnapshot): void {
    transaction(store, () => writeSnapshot(store, snapshot));
  }

  function applyImport(result: StudyFlashReadResult) {
    if (!result.canImport) {
      throw new Error('The reviewed source contains no importable rows.');
    }
    const current = loadAll();
    const nodeIds = new Set(current.nodes.map((node) => node.id));
    const cardIds = new Set(current.cards.map((card) => card.id));
    const reviewIds = new Set(current.reviewLog.map((review) => review.id));
    const sessionIds = new Set(loadLegacySessionRows(store).map((session) => session.id));
    const inserted: FlashcardsImportCounts = { ...EMPTY_COUNTS };
    let skippedExisting = 0;

    const nodes = [...current.nodes];
    for (const node of result.nodes) {
      if (nodeIds.has(node.id)) {
        skippedExisting += 1;
        continue;
      }
      nodeIds.add(node.id);
      nodes.push(node);
      inserted[kindKey(node.kind)] += 1;
    }

    const cards = [...current.cards];
    for (const card of result.cards) {
      if (cardIds.has(card.id)) {
        skippedExisting += 1;
        continue;
      }
      cardIds.add(card.id);
      cards.push(card);
      inserted.cards += 1;
      inserted.tags += card.tags.length;
      if (card.frontImageDataUrl) inserted.media += 1;
      if (card.backImageDataUrl) inserted.media += 1;
    }

    const reviews = [...current.reviewLog];
    for (const review of result.reviewLog) {
      if (reviewIds.has(review.id)) {
        skippedExisting += 1;
        continue;
      }
      reviewIds.add(review.id);
      reviews.push(review);
      inserted.reviews += 1;
    }

    const newSessions = result.legacySessions.filter((session) => {
      if (sessionIds.has(session.id)) {
        skippedExisting += 1;
        return false;
      }
      sessionIds.add(session.id);
      inserted.sessions += 1;
      return true;
    });

    const merged: FlashcardsSnapshot = { ...current, nodes, cards, reviewLog: reviews };
    transaction(store, () => {
      writeSnapshot(store, merged);
      const insertSession = store.prepare(
        'INSERT INTO flashcards_legacy_sessions (id, raw_json) VALUES (?, ?)',
      );
      for (const session of newSessions) insertSession.run(session.id, session.rawJson);
    });
    return { inserted, skippedExisting };
  }

  return {
    loadAll,
    saveAll,
    applyImport,
    countLegacySessions: () =>
      store.get<{ count: number }>('SELECT COUNT(*) AS count FROM flashcards_legacy_sessions')?.count ?? 0,
  };
}
