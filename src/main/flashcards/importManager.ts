// Phase 9c — StudyFlash dry-run and confirmed import.
//
// The original database is only ever read for hashing. Import bytes come from a
// copied DB/WAL/SHM set under the OS temp directory, and the token returned in
// the dry-run report is the only way to confirm that exact copy.

import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqliteStore } from '@/core/storage/sqliteStore';
import type {
  FlashcardsImportCounts,
  FlashcardsImportReport,
  FlashcardsImportResult,
  FlashcardsImportVerification,
} from '@/contract/flashcardsImport';
import { readStudyFlashSource } from '@/engines/studyflash/import/reader';
import type { StudyFlashReadResult } from '@/engines/studyflash/import/types';
import type { FlashcardItem, FlashcardsSnapshot } from '@/services/flashcards/flashcards.types';
import type { FlashcardsTableStore } from './store';

const PENDING_TTL_MS = 30 * 60 * 1000;
const SIDECARS = ['-wal', '-shm'] as const;

interface PendingImport {
  token: string;
  dir: string;
  sourceDb: string;
  sourceHash: FlashcardsImportReport['sourceHash'];
  copyHash: FlashcardsImportReport['sourceHash'];
  report: FlashcardsImportReport;
  readResult: StudyFlashReadResult;
  createdAt: number;
}

export interface FlashcardsImportManagerOptions {
  table: FlashcardsTableStore;
  store: SqliteStore;
  databaseFile: string;
  tempRoot: string;
  now?: () => number;
}

export interface FlashcardsImportManager {
  pick(sourceFile: string): FlashcardsImportReport;
  confirm(token: string): FlashcardsImportResult;
  cancel(token: string): boolean;
  discardAll(): void;
}

function hashFile(file: string): string {
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let read = 0;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function hashSource(dbFile: string): FlashcardsImportReport['sourceHash'] {
  const wal = `${dbFile}-wal`;
  const shm = `${dbFile}-shm`;
  return {
    db: hashFile(dbFile),
    wal: fs.existsSync(wal) ? hashFile(wal) : null,
    shm: fs.existsSync(shm) ? hashFile(shm) : null,
  };
}

function sameHash(a: FlashcardsImportReport['sourceHash'], b: FlashcardsImportReport['sourceHash']): boolean {
  return a.db === b.db && a.wal === b.wal && a.shm === b.shm;
}

function sourceCounts(snapshot: FlashcardsSnapshot, sessions: number): FlashcardsImportCounts {
  const counts: FlashcardsImportCounts = {
    years: 0,
    semesters: 0,
    courses: 0,
    topics: 0,
    cards: snapshot.cards.length,
    reviews: snapshot.reviewLog.length,
    sessions,
    tags: snapshot.cards.reduce((sum, card) => sum + card.tags.length, 0),
    media: snapshot.cards.reduce(
      (sum, card) => sum + (card.frontImageDataUrl ? 1 : 0) + (card.backImageDataUrl ? 1 : 0),
      0,
    ),
  };
  for (const node of snapshot.nodes) {
    if (node.kind === 'year') counts.years += 1;
    else if (node.kind === 'semester') counts.semesters += 1;
    else if (node.kind === 'course') counts.courses += 1;
    else counts.topics += 1;
  }
  return counts;
}

function sameCounts(a: FlashcardsImportCounts, b: FlashcardsImportCounts): boolean {
  return (Object.keys(a) as Array<keyof FlashcardsImportCounts>).every((key) => a[key] === b[key]);
}

function sameCard(a: FlashcardItem, b: FlashcardItem): boolean {
  return (
    a.id === b.id &&
    a.topicId === b.topicId &&
    a.front === b.front &&
    a.back === b.back &&
    a.easeFactor === b.easeFactor &&
    a.intervalDays === b.intervalDays &&
    a.repetitions === b.repetitions &&
    a.lapses === b.lapses &&
    a.learningStep === b.learningStep &&
    a.dueAt === b.dueAt &&
    a.suspended === b.suspended &&
    a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt &&
    JSON.stringify(a.tags) === JSON.stringify(b.tags) &&
    a.frontImageDataUrl === b.frontImageDataUrl &&
    a.backImageDataUrl === b.backImageDataUrl &&
    a.legacyJson === b.legacyJson
  );
}

function ratingHistogram(ratings: number[]): string {
  const buckets = [0, 0, 0, 0];
  for (const rating of ratings) {
    if (rating >= 0 && rating <= 3) buckets[rating] += 1;
  }
  return buckets.join(':');
}

function copySource(sourceDb: string, dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const copy = path.join(dir, 'studyflash.db');
  fs.copyFileSync(sourceDb, copy);
  for (const suffix of SIDECARS) {
    if (!fs.existsSync(`${sourceDb}${suffix}`)) continue;
    fs.copyFileSync(`${sourceDb}${suffix}`, `${copy}${suffix}`);
  }
  return copy;
}

function fingerprint(result: StudyFlashReadResult): string {
  return JSON.stringify({
    counts: result.counts,
    mapped: result.mapped,
    cards: result.cards.length,
    reviews: result.reviewLog.length,
    sessions: result.legacySessions.length,
    sample: result.sampleCardIds,
  });
}

export function createFlashcardsImportManager(
  options: FlashcardsImportManagerOptions,
): FlashcardsImportManager {
  const now = options.now ?? Date.now;
  const pending = new Map<string, PendingImport>();

  const cleanupPending = (token: string): void => {
    const item = pending.get(token);
    if (!item) return;
    pending.delete(token);
    fs.rmSync(item.dir, { recursive: true, force: true });
  };

  const pruneExpired = (): void => {
    for (const item of [...pending.values()]) {
      if (now() - item.createdAt > PENDING_TTL_MS) cleanupPending(item.token);
    }
  };

  const pick = (sourceFile: string): FlashcardsImportReport => {
    pruneExpired();
    if (!fs.existsSync(sourceFile)) {
      throw new Error(`StudyFlash database not found: ${sourceFile}`);
    }
    const token = randomUUID();
    const dir = path.join(options.tempRoot, `soren-flashcards-import-${token}`);
    const before = hashSource(sourceFile);
    const copy = copySource(sourceFile, dir);
    const after = hashSource(sourceFile);
    if (!sameHash(before, after)) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new Error('The source database changed while it was being copied. Close StudyFlash and try again.');
    }

    let readResult: StudyFlashReadResult;
    try {
      readResult = readStudyFlashSource(copy);
    } catch (error) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new Error(`The copied database could not be read: ${(error as Error).message}`, { cause: error });
    }

    const report: FlashcardsImportReport = {
      token,
      sourceName: path.basename(sourceFile),
      sourceHash: after,
      counts: readResult.counts,
      mapped: readResult.mapped,
      anomalies: readResult.anomalies,
      duplicates: readResult.duplicates,
      unknownColumns: readResult.unknownColumns,
      canImport: readResult.canImport,
      sourceChanged: false,
      sampleCardIds: readResult.sampleCardIds,
    };
    pending.set(token, {
      token,
      dir,
      sourceDb: sourceFile,
      sourceHash: after,
      copyHash: hashSource(copy),
      report,
      readResult,
      createdAt: now(),
    });
    return report;
  };

  const confirm = (token: string): FlashcardsImportResult => {
    const startedAt = now();
    const item = pending.get(token);
    if (!item) throw new Error('This import report has expired. Choose the database again.');
    if (now() - item.createdAt > PENDING_TTL_MS) {
      cleanupPending(token);
      throw new Error('This import report has expired. Choose the database again.');
    }

    const currentSourceHash = hashSource(item.sourceDb);
    if (!sameHash(currentSourceHash, item.sourceHash)) {
      throw new Error('The original database changed after the dry run. Choose it again and review the report.');
    }

    const copy = path.join(item.dir, 'studyflash.db');
    if (!sameHash(hashSource(copy), item.copyHash)) {
      throw new Error('The reviewed copy changed before import. Choose the database again.');
    }
    const reRead = readStudyFlashSource(copy);
    if (fingerprint(reRead) !== fingerprint(item.readResult)) {
      throw new Error('The reviewed copy changed before import. Choose the database again.');
    }

    const before = options.table.loadAll();
    const beforeSessions = options.table.countLegacySessions();
    const backupDir = path.join(path.dirname(options.databaseFile), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `soren-flashcards-${stamp}.db`);
    options.store.backup(backupPath);

    let applied: { inserted: FlashcardsImportCounts; skippedExisting: number };
    try {
      applied = options.table.applyImport(reRead);
    } catch (error) {
      throw new Error(`Import failed and was rolled back: ${(error as Error).message}`, { cause: error });
    }

    const after = options.table.loadAll();
    const afterSessions = options.table.countLegacySessions();
    const expected = sourceCounts(before, beforeSessions);
    for (const key of Object.keys(expected) as Array<keyof FlashcardsImportCounts>) {
      expected[key] += applied.inserted[key];
    }
    const actual = sourceCounts(after, afterSessions);
    const sampleCards = reRead.sampleCardIds
      .map((id) => reRead.cards.find((card) => card.id === id))
      .filter((card): card is FlashcardItem => card !== undefined);
    const samplesMatch =
      sampleCards.length === 0 ||
      sampleCards.every((sourceCard) => {
        const localCard = after.cards.find((card) => card.id === sourceCard.id);
        return localCard ? sameCard(localCard, sourceCard) : false;
      });
    const expectedRatings = [
      ...before.reviewLog.map((review) => review.rating),
      ...reRead.reviewLog.filter((review) => !before.reviewLog.some((existing) => existing.id === review.id)).map((review) => review.rating),
    ];
    const verification: FlashcardsImportVerification = {
      countsMatch: sameCounts(expected, actual),
      samplesMatch,
      reviewTotalsMatch: ratingHistogram(expectedRatings) === ratingHistogram(after.reviewLog.map((review) => review.rating)),
      sourceHashUnchanged: sameHash(hashSource(item.sourceDb), item.sourceHash),
    };

    cleanupPending(token);
    return {
      report: item.report,
      inserted: applied.inserted,
      skippedExisting: applied.skippedExisting,
      backupPath,
      verification,
      elapsedMs: Math.max(0, now() - startedAt),
    };
  };

  return {
    pick,
    confirm,
    cancel: (token) => {
      if (!pending.has(token)) return false;
      cleanupPending(token);
      return true;
    },
    discardAll: () => {
      for (const token of [...pending.keys()]) cleanupPending(token);
    },
  };
}
