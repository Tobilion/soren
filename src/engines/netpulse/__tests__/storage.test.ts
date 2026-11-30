// Phase 7c — NetPulse SQLite storage, retention/downsampling and migration tests.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createNetpulseStorage, NETPULSE_MIGRATION_VERSION } from '../storage';

const DAY = 24 * 60 * 60 * 1_000;
const NOW = 1_800_000_000_000;

function harness(options: { maxRawSamples?: number } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-netpulse-storage-'));
  const store = SqliteStore.open(path.join(dir, 'soren.db'));
  const storage = createNetpulseStorage(store, { nowMs: () => NOW, maxRawSamples: options.maxRawSamples });
  return { store, storage, dir };
}

describe('NetPulse SQLite storage (Phase 7c)', () => {
  it('migrates to user_version 3 with tables and indexes', () => {
    const { store } = harness();
    expect(store.version()).toBe(NETPULSE_MIGRATION_VERSION);
    const tables = store
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'netpulse_%'")
      .map((row) => row.name);
    expect(tables.sort()).toEqual(['netpulse_outages', 'netpulse_samples', 'netpulse_tests']);
    const indexes = store
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_netpulse_%'")
      .map((row) => row.name);
    expect(indexes).toContain('idx_netpulse_samples_time');
    expect(indexes).toContain('idx_netpulse_tests_time');
    expect(indexes).toContain('idx_netpulse_outages_start');
    store.close();
  });

  it('round-trips samples, tests and outages', () => {
    const { store, storage } = harness();
    const id = storage.insertSample({
      timestampMs: NOW,
      downloadMbps: 42.5,
      uploadMbps: 12,
      pingMs: 18,
      jitterMs: 2,
      lossPct: 0,
      server: 'Melbicom (Lagos, Nigeria)',
      engine: 'ping',
    });
    expect(id).toBeGreaterThan(0);

    storage.insertTest({ timestampMs: NOW, status: 'ok', downloadMbps: 42.5, engine: 'ping' });
    storage.upsertOutage({
      startMs: NOW - 10_000,
      endMs: NOW,
      durationMs: 10_000,
      cause: 'outage',
      targetsFailed: ['1.1.1.1', '8.8.8.8'],
    });

    expect(storage.listSamples()[0]).toMatchObject({ downloadMbps: 42.5, engine: 'ping' });
    expect(storage.listTests()[0]).toMatchObject({ status: 'ok', downloadMbps: 42.5 });
    expect(storage.listOutages()[0]).toMatchObject({ durationMs: 10_000, targetsFailed: ['1.1.1.1', '8.8.8.8'] });

    storage.upsertOutage({
      startMs: NOW - 10_000,
      endMs: NOW + 5_000,
      durationMs: 15_000,
      cause: 'outage',
      targetsFailed: ['1.1.1.1'],
    });
    expect(storage.listOutages()).toHaveLength(1);
    expect(storage.listOutages()[0]?.durationMs).toBe(15_000);
    store.close();
  });

  it('sets busy_timeout for concurrent main/worker connections', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-netpulse-concurrent-'));
    const file = path.join(dir, 'soren.db');
    const mainStore = SqliteStore.open(file);
    const workerStore = SqliteStore.open(file);
    const mainStorage = createNetpulseStorage(mainStore, { nowMs: () => NOW });
    const workerStorage = createNetpulseStorage(workerStore, { nowMs: () => NOW });

    expect(Number(mainStore.get<{ timeout: number }>('PRAGMA busy_timeout')?.timeout)).toBe(5_000);
    expect(Number(workerStore.get<{ timeout: number }>('PRAGMA busy_timeout')?.timeout)).toBe(5_000);

    // Both processes write at the same time; WAL + busy_timeout must serialize them.
    const results = await Promise.all([
      Promise.resolve().then(() => mainStorage.insertSample({ timestampMs: NOW, pingMs: 10 })),
      Promise.resolve().then(() => workerStorage.insertSample({ timestampMs: NOW + 1, pingMs: 20 })),
    ]);
    expect(results.every((id) => id > 0)).toBe(true);
    expect(mainStorage.countRawSamples()).toBe(2);
    mainStore.close();
    workerStore.close();
  });

  it('records a failed speed test as failed, never as an outage', () => {
    const { store, storage } = harness();
    storage.insertTest({ timestampMs: NOW, status: 'failed', detail: 'Speed test failed: refused', engine: 'ookla' });
    expect(storage.listTests()[0]).toMatchObject({ status: 'failed', detail: 'Speed test failed: refused' });
    expect(storage.listOutages()).toHaveLength(0);
    store.close();
  });

  it('downsamples raw samples older than 30 days into hourly buckets', () => {
    const { store, storage } = harness();
    const oldBucket = NOW - 40 * DAY;
    storage.insertSample({ timestampMs: oldBucket, pingMs: 10, lossPct: 0 });
    storage.insertSample({ timestampMs: oldBucket + 1_000, pingMs: 20, lossPct: 0 });
    storage.insertSample({ timestampMs: NOW - 1_000, pingMs: 15, lossPct: 0 });

    const result = storage.applyRetention();
    expect(result.downsampledBuckets).toBe(1);
    expect(result.deletedRaw).toBe(2);
    const hourly = storage.listSamples({ granularity: 'hourly' });
    expect(hourly).toHaveLength(1);
    expect(hourly[0]?.pingMs).toBe(15);
    expect(storage.countRawSamples()).toBe(1);
    expect(storage.listSamples({ granularity: 'raw' })[0]?.timestampMs).toBe(NOW - 1_000);

    // Idempotent: re-running does not duplicate the hourly bucket.
    expect(storage.applyRetention().downsampledBuckets).toBe(0);
    expect(storage.listSamples({ granularity: 'hourly' })).toHaveLength(1);
    store.close();
  });

  it('caps raw sample count and drops the oldest rows', () => {
    const { store, storage } = harness({ maxRawSamples: 3 });
    for (let i = 0; i < 5; i += 1) {
      storage.insertSample({ timestampMs: NOW - (5 - i) * 1_000, pingMs: i });
    }
    const result = storage.applyRetention();
    expect(result.capped).toBe(2);
    expect(storage.countRawSamples()).toBe(3);
    expect(storage.listSamples({ granularity: 'raw' }).map((s) => s.timestampMs)).toEqual([
      NOW - 3_000, NOW - 2_000, NOW - 1_000,
    ]);
    store.close();
  });
});
