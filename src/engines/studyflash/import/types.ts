// Phase 9a — source types and the report shape produced by the read-only reader.

import type {
  FlashcardItem,
  FlashcardNode,
  FlashcardsSettings,
  ReviewLogEntry,
} from '@/services/flashcards/flashcards.types';
import type {
  FlashcardsImportAnomaly,
  FlashcardsImportCounts,
  FlashcardsImportDuplicate,
} from '@/contract/flashcardsImport';

export interface LegacyTable {
  name: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

export interface LegacySessionRow {
  id: string;
  rawJson: string;
}

export interface StudyFlashReadResult {
  nodes: FlashcardNode[];
  cards: FlashcardItem[];
  reviewLog: ReviewLogEntry[];
  settings: FlashcardsSettings;
  legacySessions: LegacySessionRow[];
  counts: FlashcardsImportCounts;
  mapped: FlashcardsImportCounts;
  anomalies: FlashcardsImportAnomaly[];
  duplicates: FlashcardsImportDuplicate[];
  unknownColumns: Record<string, string[]>;
  canImport: boolean;
  sampleCardIds: string[];
}

export const EMPTY_COUNTS: FlashcardsImportCounts = {
  years: 0,
  semesters: 0,
  courses: 0,
  topics: 0,
  cards: 0,
  reviews: 0,
  sessions: 0,
  tags: 0,
  media: 0,
};

export const DEFAULT_SETTINGS: FlashcardsSettings = {
  leechThreshold: 5,
  fuzzEnabled: false,
};

export function addCount(
  counts: FlashcardsImportCounts,
  key: keyof FlashcardsImportCounts,
  amount = 1,
): void {
  counts[key] += amount;
}
