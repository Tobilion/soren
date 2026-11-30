// Phase 7c — NetPulse SQLite storage: samples, tests and outages with indexes,
// 30-day downsampling and a raw-sample size cap. Schema changes go through
// SqliteStore.migrate (PRAGMA user_version, backup + transactional rollback).

import { SqliteStore } from '@/core/storage/sqliteStore';

export const NETPULSE_MIGRATION_VERSION = 3;
export const DEFAULT_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
export const DEFAULT_MAX_RAW_SAMPLES = 20_000;
const HOUR_MS = 60 * 60 * 1_000;

const MIGRATION = {
  version: NETPULSE_MIGRATION_VERSION,
  name: 'create-netpulse-tables',
  sql: `
    CREATE TABLE IF NOT EXISTS netpulse_samples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestampMs INTEGER NOT NULL,
      granularity TEXT NOT NULL DEFAULT 'raw',
      downloadMbps REAL,
      uploadMbps REAL,
      pingMs REAL,
      jitterMs REAL,
      lossPct REAL,
      loadedLatencyMs REAL,
      server TEXT,
      client TEXT,
      engine TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_netpulse_samples_time ON netpulse_samples(timestampMs);
    CREATE INDEX IF NOT EXISTS idx_netpulse_samples_granularity_time ON netpulse_samples(granularity, timestampMs);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_netpulse_samples_hourly ON netpulse_samples(timestampMs) WHERE granularity = 'hourly';

    CREATE TABLE IF NOT EXISTS netpulse_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestampMs INTEGER NOT NULL,
      status TEXT NOT NULL,
      downloadMbps REAL,
      uploadMbps REAL,
      pingMs REAL,
      jitterMs REAL,
      detail TEXT,
      engine TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_netpulse_tests_time ON netpulse_tests(timestampMs);

    CREATE TABLE IF NOT EXISTS netpulse_outages (
      startMs INTEGER PRIMARY KEY,
      endMs INTEGER,
      durationMs INTEGER NOT NULL,
      cause TEXT NOT NULL,
      targetsFailed TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_netpulse_outages_start ON netpulse_outages(startMs);
  `,
} as const;

export interface NetpulseSample {
  timestampMs: number;
  downloadMbps?: number | null;
  uploadMbps?: number | null;
  pingMs?: number | null;
  jitterMs?: number | null;
  lossPct?: number | null;
  loadedLatencyMs?: number | null;
  server?: string | null;
  client?: string | null;
  engine?: string | null;
}

export interface NetpulseTest {
  timestampMs: number;
  status: 'ok' | 'failed' | 'partial';
  downloadMbps?: number | null;
  uploadMbps?: number | null;
  pingMs?: number | null;
  jitterMs?: number | null;
  detail?: string | null;
  engine?: string | null;
}

export interface NetpulseOutage {
  startMs: number;
  endMs: number | null;
  durationMs: number;
  cause: string;
  targetsFailed: string[];
}

export interface RetentionResult {
  downsampledBuckets: number;
  deletedRaw: number;
  capped: number;
}

export interface NetpulseStorageOptions {
  nowMs?: () => number;
  retentionMs?: number;
  maxRawSamples?: number;
}

export interface NetpulseStorage {
  insertSample(sample: NetpulseSample): number;
  insertTest(test: NetpulseTest): number;
  upsertOutage(outage: NetpulseOutage): void;
  listSamples(options?: { granularity?: 'raw' | 'hourly'; limit?: number }): NetpulseSample[];
  listTests(limit?: number): NetpulseTest[];
  listOutages(): NetpulseOutage[];
  countRawSamples(): number;
  applyRetention(): RetentionResult;
}

export function createNetpulseStorage(
  store: SqliteStore,
  options: NetpulseStorageOptions = {},
): NetpulseStorage {
  store.migrate([MIGRATION]);
  const nowMs = options.nowMs ?? Date.now;
  const retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS;
  const maxRawSamples = options.maxRawSamples ?? DEFAULT_MAX_RAW_SAMPLES;

  return {
    insertSample(sample) {
      const info = store.run(
        `INSERT INTO netpulse_samples
          (timestampMs, granularity, downloadMbps, uploadMbps, pingMs, jitterMs, lossPct, loadedLatencyMs, server, client, engine)
         VALUES (?, 'raw', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          sample.timestampMs,
          sample.downloadMbps ?? null,
          sample.uploadMbps ?? null,
          sample.pingMs ?? null,
          sample.jitterMs ?? null,
          sample.lossPct ?? null,
          sample.loadedLatencyMs ?? null,
          sample.server ?? null,
          sample.client ?? null,
          sample.engine ?? null,
        ],
      );
      return Number(info.lastInsertRowid ?? 0);
    },

    insertTest(test) {
      const info = store.run(
        `INSERT INTO netpulse_tests
          (timestampMs, status, downloadMbps, uploadMbps, pingMs, jitterMs, detail, engine)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          test.timestampMs,
          test.status,
          test.downloadMbps ?? null,
          test.uploadMbps ?? null,
          test.pingMs ?? null,
          test.jitterMs ?? null,
          test.detail ?? null,
          test.engine ?? null,
        ],
      );
      return Number(info.lastInsertRowid ?? 0);
    },

    upsertOutage(outage) {
      store.run(
        `INSERT OR REPLACE INTO netpulse_outages (startMs, endMs, durationMs, cause, targetsFailed)
         VALUES (?, ?, ?, ?, ?)`,
        [
          outage.startMs,
          outage.endMs,
          outage.durationMs,
          outage.cause,
          JSON.stringify(outage.targetsFailed),
        ],
      );
    },

    listSamples(options) {
      const rows = store.all<Record<string, number | string | null>>(
        `SELECT timestampMs, granularity, downloadMbps, uploadMbps, pingMs, jitterMs, lossPct, loadedLatencyMs, server, client, engine
         FROM netpulse_samples
         ${options?.granularity ? 'WHERE granularity = ?' : ''}
         ORDER BY timestampMs ASC
         ${options?.limit ? 'LIMIT ?' : ''}`,
        [
          ...(options?.granularity ? [options.granularity] : []),
          ...(options?.limit ? [options.limit] : []),
        ],
      );
      return rows.map((row) => ({
        timestampMs: Number(row.timestampMs),
        downloadMbps: row.downloadMbps as number | null,
        uploadMbps: row.uploadMbps as number | null,
        pingMs: row.pingMs as number | null,
        jitterMs: row.jitterMs as number | null,
        lossPct: row.lossPct as number | null,
        loadedLatencyMs: row.loadedLatencyMs as number | null,
        server: row.server as string | null,
        client: row.client as string | null,
        engine: row.engine as string | null,
      }));
    },

    listTests(limit = 100) {
      const rows = store.all<Record<string, number | string | null>>(
        `SELECT timestampMs, status, downloadMbps, uploadMbps, pingMs, jitterMs, detail, engine
         FROM netpulse_tests ORDER BY timestampMs DESC LIMIT ?`,
        [limit],
      );
      return rows.map((row) => ({
        timestampMs: Number(row.timestampMs),
        status: row.status as NetpulseTest['status'],
        downloadMbps: row.downloadMbps as number | null,
        uploadMbps: row.uploadMbps as number | null,
        pingMs: row.pingMs as number | null,
        jitterMs: row.jitterMs as number | null,
        detail: row.detail as string | null,
        engine: row.engine as string | null,
      }));
    },

    listOutages() {
      const rows = store.all<Record<string, number | string | null>>(
        'SELECT startMs, endMs, durationMs, cause, targetsFailed FROM netpulse_outages ORDER BY startMs ASC',
      );
      return rows.map((row) => ({
        startMs: Number(row.startMs),
        endMs: row.endMs === null ? null : Number(row.endMs),
        durationMs: Number(row.durationMs),
        cause: String(row.cause),
        targetsFailed: JSON.parse(String(row.targetsFailed)) as string[],
      }));
    },

    countRawSamples() {
      const row = store.get<{ count: number }>(
        "SELECT COUNT(*) AS count FROM netpulse_samples WHERE granularity = 'raw'",
      );
      return Number(row?.count ?? 0);
    },

    applyRetention() {
      const cutoff = nowMs() - retentionMs;
      const buckets = store.all<{ bucket: number }>(
        `SELECT DISTINCT CAST(timestampMs / ${HOUR_MS} AS INTEGER) * ${HOUR_MS} AS bucket
         FROM netpulse_samples WHERE granularity = 'raw' AND timestampMs < ?`,
        [cutoff],
      );
      for (const { bucket } of buckets) {
        store.run(
          `INSERT OR IGNORE INTO netpulse_samples
            (timestampMs, granularity, downloadMbps, uploadMbps, pingMs, jitterMs, lossPct, loadedLatencyMs, server, client, engine)
           SELECT ?, 'hourly', AVG(downloadMbps), AVG(uploadMbps), AVG(pingMs), AVG(jitterMs),
                  AVG(lossPct), AVG(loadedLatencyMs), 'downsample', NULL, 'downsample'
           FROM netpulse_samples
           WHERE granularity = 'raw' AND timestampMs >= ? AND timestampMs < ?`,
          [bucket, bucket, bucket + HOUR_MS],
        );
      }
      const deleted = store.run(
        "DELETE FROM netpulse_samples WHERE granularity = 'raw' AND timestampMs < ?",
        [cutoff],
      ).changes;
      const count = this.countRawSamples();
      const capped = Math.max(0, count - maxRawSamples);
      if (capped > 0) {
        store.run(
          `DELETE FROM netpulse_samples WHERE granularity = 'raw' AND id IN (
             SELECT id FROM netpulse_samples WHERE granularity = 'raw'
             ORDER BY timestampMs ASC LIMIT ?
           )`,
          [capped],
        );
      }
      return { downsampledBuckets: buckets.length, deletedRaw: deleted, capped };
    },
  };
}
