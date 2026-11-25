// Tests for the Stage A import/export flow (Phase 6d).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '../electronStorage';
import {
  dryRunStageA,
  exportStageA,
  importStageA,
  type StageAExport,
} from '../stageAImport';
import { StageAExportSchema } from '@/contract/stageA';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-stageA-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));
const storage = createElectronStorage(store);

function makeExport(entries: Array<{ key: string; value: unknown }>): StageAExport {
  return { version: 1, exportedAt: '2026-11-25T00:00:00.000Z', entries };
}

describe('Stage A export/import (Phase 6d)', () => {
  it('dryRun dedupes keys, counts entries, and flags anomalies', () => {
    const data = makeExport([
      { key: 'soren:notes.v1', value: { notes: ['a'] } },
      { key: 'soren:notes.v1', value: { notes: ['DUPLICATE'] } }, // duplicate: first wins
      { key: 'soren:undefined-value', value: undefined }, // anomaly
      { key: 'notes.v1', value: null },
    ]);
    const dry = dryRunStageA(data);
    expect(dry.entries.map((e) => e.key)).toEqual(['soren:notes.v1', 'notes.v1']);
    expect(dry.duplicateKeys).toEqual(['soren:notes.v1']);
    expect(dry.anomalies.map((a) => a.key)).toEqual(['soren:undefined-value']);
  });

  it('importStageA writes entries and is idempotent', async () => {
    const data = makeExport([
      { key: 'soren:notes.v1', value: { notes: ['n1'], ts: 1 } },
      { key: 'soren:timers.v1', value: [] },
    ]);
    const first = await importStageA(storage, data);
    expect(first.imported).toBe(2);
    expect(first.dryRun.anomalies).toHaveLength(0);
    const afterFirst = await storage.get<{ notes: string[] }>('soren:notes.v1');
    expect(afterFirst.ok && afterFirst.value).toEqual({ notes: ['n1'], ts: 1 });

    // Idempotency: same export imported again does not grow data.
    const second = await importStageA(storage, data);
    expect(second.imported).toBe(2);
    const keys = await storage.keys('soren:');
    expect(keys.ok && keys.value.sort()).toEqual(['soren:notes.v1', 'soren:timers.v1']);
  });

  it('importStageA records anomalies for keys the service rejects', async () => {
    const data = makeExport([
      { key: 'soren:ok.v1', value: 1 },
      { key: 'future:namespace', value: 1 }, // rejected by storageKeyViolation
    ]);
    const result = await importStageA(storage, data);
    expect(result.imported).toBe(1);
    expect(result.anomalies.length).toBeGreaterThan(0);
  });

  it('exportStageA snapshots every soren:* key', async () => {
    await storage.set('soren:notes.v1', { hello: 'export' });
    const res = await exportStageA(storage);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.version).toBe(1);
    const notes = res.value.entries.find((e) => e.key === 'soren:notes.v1');
    expect(notes).toBeDefined();
    if (notes) expect(JSON.stringify(notes.value)).toBe('{"hello":"export"}');
  });

  it('validateStageAExport rejects malformed documents', () => {
    expect(() => StageAExportSchema.parse({ version: 1, entries: [] })).toThrow();
    expect(() =>
      StageAExportSchema.parse({ version: 1, exportedAt: '', entries: [{ key: '', value: 1 }] }),
    ).toThrow();
    expect(
      StageAExportSchema.parse({ version: 1, exportedAt: 'x', entries: [] }),
    ).toEqual({
      version: 1,
      exportedAt: 'x',
      entries: [],
    });
  });
});
