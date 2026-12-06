// Phase 9 — StudyFlash import and real Flashcards service contracts.
//
// The renderer never opens the source database. Main copies the chosen DB (plus
// its WAL/SHM sidecars) to a temporary directory, hashes the original, and
// returns a dry-run report. Confirming uses the token from that report so the
// imported bytes are exactly the ones the user reviewed.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const FLASHCARDS_LOAD = 'flashcards:load';
export const FLASHCARDS_SAVE = 'flashcards:save';
export const FLASHCARDS_IMPORT_PICK = 'flashcards:import:pick';
export const FLASHCARDS_IMPORT_CONFIRM = 'flashcards:import:confirm';
export const FLASHCARDS_IMPORT_CANCEL = 'flashcards:import:cancel';

export const FlashcardsImportCountsSchema = z.object({
  years: z.number().int().nonnegative(),
  semesters: z.number().int().nonnegative(),
  courses: z.number().int().nonnegative(),
  topics: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),
  reviews: z.number().int().nonnegative(),
  sessions: z.number().int().nonnegative(),
  tags: z.number().int().nonnegative(),
  media: z.number().int().nonnegative(),
});
export type FlashcardsImportCounts = z.infer<typeof FlashcardsImportCountsSchema>;

export const FlashcardsImportAnomalySchema = z.object({
  table: z.string().min(1),
  sourceId: z.string().nullable(),
  kind: z.enum([
    'missing-table',
    'missing-field',
    'orphan',
    'invalid-date',
    'invalid-rating',
    'invalid-number',
    'odd-encoding',
    'unsupported-media',
    'other',
  ]),
  detail: z.string().min(1),
});
export type FlashcardsImportAnomaly = z.infer<typeof FlashcardsImportAnomalySchema>;

export const FlashcardsImportDuplicateSchema = z.object({
  table: z.string().min(1),
  key: z.string().min(1),
  count: z.number().int().min(2),
});
export type FlashcardsImportDuplicate = z.infer<typeof FlashcardsImportDuplicateSchema>;

export const FlashcardsSourceHashSchema = z.object({
  db: z.string().min(1),
  wal: z.string().min(1).nullable(),
  shm: z.string().min(1).nullable(),
});
export type FlashcardsSourceHash = z.infer<typeof FlashcardsSourceHashSchema>;

export const FlashcardsImportReportSchema = z.object({
  token: z.string().min(1),
  sourceName: z.string().min(1),
  sourceHash: FlashcardsSourceHashSchema,
  counts: FlashcardsImportCountsSchema,
  mapped: FlashcardsImportCountsSchema,
  anomalies: z.array(FlashcardsImportAnomalySchema).max(500),
  duplicates: z.array(FlashcardsImportDuplicateSchema).max(200),
  unknownColumns: z.record(z.string(), z.array(z.string())),
  canImport: z.boolean(),
  sourceChanged: z.boolean().default(false),
  sampleCardIds: z.array(z.string()).max(10).default([]),
});
export type FlashcardsImportReport = z.infer<typeof FlashcardsImportReportSchema>;

export const FlashcardsImportVerificationSchema = z.object({
  countsMatch: z.boolean(),
  samplesMatch: z.boolean(),
  reviewTotalsMatch: z.boolean(),
  sourceHashUnchanged: z.boolean(),
});
export type FlashcardsImportVerification = z.infer<typeof FlashcardsImportVerificationSchema>;

export const FlashcardsImportResultSchema = z.object({
  report: FlashcardsImportReportSchema,
  inserted: FlashcardsImportCountsSchema,
  skippedExisting: z.number().int().nonnegative(),
  backupPath: z.string().min(1),
  verification: FlashcardsImportVerificationSchema,
  elapsedMs: z.number().nonnegative(),
});
export type FlashcardsImportResult = z.infer<typeof FlashcardsImportResultSchema>;

const serviceErrorSchema = z.object({
  code: z.enum(['TIMEOUT', 'DENIED', 'NOT_FOUND', 'INVALID', 'OFFLINE', 'UNKNOWN']),
  message: z.string(),
  retryable: z.boolean(),
  details: z.string().optional(),
});

export function flashcardsResult<T extends z.ZodTypeAny>(value: T) {
  return z.union([
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), error: serviceErrorSchema }),
  ]);
}

declareChannel(FLASHCARDS_LOAD, z.object({}), {
  response: flashcardsResult(z.unknown()),
  permissions: ['storage'],
  purpose: 'Load the full flashcards snapshot from the main-process SQLite store.',
});

declareChannel(FLASHCARDS_SAVE, z.object({ snapshot: z.unknown() }), {
  response: flashcardsResult(z.void()),
  permissions: ['storage'],
  purpose: 'Validate and save the full flashcards snapshot in one transaction.',
});

declareChannel(FLASHCARDS_IMPORT_PICK, z.object({}), {
  response: flashcardsResult(FlashcardsImportReportSchema.nullable()),
  permissions: ['fs.read'],
  purpose: 'Pick a StudyFlash database, copy it, and return a dry-run import report.',
});

declareChannel(
  FLASHCARDS_IMPORT_CONFIRM,
  z.object({ token: z.string().min(1).max(128) }),
  {
    response: flashcardsResult(FlashcardsImportResultSchema),
    permissions: ['fs.read', 'storage'],
    purpose: 'Back up the Soren database and import the reviewed StudyFlash copy in one transaction.',
  },
);

declareChannel(
  FLASHCARDS_IMPORT_CANCEL,
  z.object({ token: z.string().min(1).max(128) }),
  {
    response: z.object({ canceled: z.boolean() }),
    permissions: ['fs.read'],
    purpose: 'Discard a pending dry-run copy.',
  },
);
