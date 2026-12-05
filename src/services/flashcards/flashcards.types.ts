import { z } from 'zod';
import type { Result } from '@/contract';
import type {
  FlashcardsImportReport,
  FlashcardsImportResult,
} from '@/contract/flashcardsImport';

export const CollectionKindSchema = z.enum(['year', 'semester', 'course', 'topic']);
export type CollectionKind = z.infer<typeof CollectionKindSchema>;

export const FlashcardNodeSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
  kind: CollectionKindSchema,
  name: z.string().min(1),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Raw source columns that have no Soren field (Phase 9 import). */
  legacyJson: z.string().optional(),
});
export type FlashcardNode = z.infer<typeof FlashcardNodeSchema>;

export const FlashcardRatingSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type FlashcardRating = z.infer<typeof FlashcardRatingSchema>;

export const FlashcardItemSchema = z.object({
  id: z.string().min(1),
  topicId: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
  frontImageDataUrl: z.string().optional(),
  backImageDataUrl: z.string().optional(),
  tags: z.array(z.string()).default([]),
  easeFactor: z.number().min(1.3),
  intervalDays: z.number().min(0),
  repetitions: z.number().int().min(0),
  lapses: z.number().int().min(0),
  learningStep: z.number().int().min(0).default(0),
  dueAt: z.number(),
  suspended: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Raw source columns that have no Soren field (Phase 9 import). */
  legacyJson: z.string().optional(),
});
export type FlashcardItem = z.infer<typeof FlashcardItemSchema>;

export const ReviewLogEntrySchema = z.object({
  id: z.string().min(1),
  cardId: z.string().min(1),
  topicId: z.string().min(1),
  rating: FlashcardRatingSchema,
  timestamp: z.number(),
  elapsedMs: z.number().min(0),
  prevIntervalDays: z.number(),
  nextIntervalDays: z.number(),
  prevEaseFactor: z.number(),
  nextEaseFactor: z.number(),
  prevReps: z.number().int(),
  nextReps: z.number().int(),
  prevLapses: z.number().int(),
  /** Raw source columns that have no Soren field (Phase 9 import). */
  legacyJson: z.string().optional(),
});
export type ReviewLogEntry = z.infer<typeof ReviewLogEntrySchema>;

export const FlashcardsSettingsSchema = z.object({
  leechThreshold: z.number().int().min(2).max(20).default(5),
  fuzzEnabled: z.boolean().default(false),
});
export type FlashcardsSettings = z.infer<typeof FlashcardsSettingsSchema>;

export const FlashcardsSnapshotSchema = z.object({
  version: z.literal(1),
  nodes: z.array(FlashcardNodeSchema),
  cards: z.array(FlashcardItemSchema),
  reviewLog: z.array(ReviewLogEntrySchema),
  settings: FlashcardsSettingsSchema,
});
export type FlashcardsSnapshot = z.infer<typeof FlashcardsSnapshotSchema>;

export interface FlashcardsService {
  loadAll(): Promise<Result<FlashcardsSnapshot>>;
  saveAll(snapshot: FlashcardsSnapshot): Promise<Result<void>>;
  /**
   * StudyFlash import (Phase 9c). The desktop service copies the chosen database
   * and returns a dry-run report; the browser preview returns null because it
   * cannot read local files.
   */
  pickStudyFlashImport(): Promise<Result<FlashcardsImportReport | null>>;
  confirmStudyFlashImport(token: string): Promise<Result<FlashcardsImportResult>>;
  cancelStudyFlashImport(token: string): Promise<Result<boolean>>;
}
