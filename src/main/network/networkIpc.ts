// Phase 7d — main-process handlers backing the real NetworkService.
// Reads come from NetPulse SQLite tables; writes/settings use the shared KV.

import { ok, type Result } from '@/contract/result';
import type { IpcMain } from 'electron';
import {
  NETWORK_HISTORY, NETWORK_LATEST, NETWORK_LOG, NETWORK_OUTAGES,
  NETWORK_PROGRESS, NETWORK_PULSE, NETWORK_SETTINGS_GET, NETWORK_SETTINGS_SET,
  NETWORK_SPEEDTEST, NETWORK_STATE, NETWORK_CONSENT_GET, NETWORK_CONSENT_SET,
} from '@/contract/networkEngine';
import type { NetworkPulseSample } from '@/contract/services';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '@/main/storage/electronStorage';
import { registerIpcHandlers } from '@/main/ipc/ipcMainBridge';
import { createNetpulseStorage } from '@/engines/netpulse/storage';
import type {
  NetworkHistorySnapshot, NetworkLogEntry, NetworkOutage, NetworkRange,
  NetworkSettings, SpeedResult,
} from '@/services/network/network.types';
import { DEFAULT_NETWORK_SETTINGS } from '@/services/network/networkSeed';

const SETTINGS_KEY = 'network.settings.v1';
const CONSENT_KEY = 'network.ookla.consent.v1';

export const NETPULSE_CONSENT_KEY = CONSENT_KEY;

export async function readConsent(
  kv: ReturnType<typeof createElectronStorage>,
): Promise<{ granted: boolean; at: number | null }> {
  const res = await kv.get<{ granted: boolean; at: number | null }>(CONSENT_KEY);
  return res.ok && res.value ? res.value : { granted: false, at: null };
}

export interface NetworkEngineOptions {
  store: SqliteStore;
  send: (channel: string, payload: unknown) => void;
  getLatestSample: () => NetworkPulseSample | null;
  ipcMain?: IpcMain;
  runSpeedTest?: () => Promise<Result<SpeedResult>>;
}

export interface NetworkEngineHandlers {
  publishPulse(sample: NetworkPulseSample): void;
  publishState(): void;
  publishProgress(payload: unknown): void;
  getLatest(): NetworkPulseSample | null;
}

function cutoffFor(range: NetworkRange, nowMs: number): number {
  const day = 24 * 60 * 60 * 1_000;
  return nowMs - (range === '24h' ? day : range === '7d' ? 7 * day : 30 * day);
}

export function createNetworkEngineHandlers(options: NetworkEngineOptions): NetworkEngineHandlers {
  const engine = createNetpulseStorage(options.store);
  const kv = createElectronStorage(options.store);
  let latest = options.getLatestSample();

  const readSettings = async (): Promise<NetworkSettings> => {
    const res = await kv.get<NetworkSettings>(SETTINGS_KEY);
    return { ...DEFAULT_NETWORK_SETTINGS, ...(res.ok && res.value ? res.value : {}) };
  };

  const history = (range: NetworkRange): NetworkHistorySnapshot => {
    const cutoff = cutoffFor(range, Date.now());
    const samples = engine.listSamples().filter((sample) => sample.timestampMs >= cutoff);
    const points = samples.map((sample) => ({
      timestamp: sample.timestampMs,
      downMbps: sample.downloadMbps ?? 0,
      upMbps: sample.uploadMbps ?? 0,
      latencyMs: sample.pingMs ?? 0,
      lossPct: sample.lossPct ?? 0,
      ok: (sample.lossPct ?? 100) < 100,
    }));
    const latencies = points.map((point) => point.latencyMs).sort((a, b) => a - b);
    const percentile = (pct: number): number =>
      latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor((latencies.length - 1) * pct))]! : 0;
    const outages = engine.listOutages().filter((outage) => outage.startMs >= cutoff);
    const byDay = new Map<string, { outages: number; latencySum: number; latencyCount: number }>();
    for (const point of points) {
      const dateKey = new Date(point.timestamp).toISOString().slice(0, 10);
      const entry = byDay.get(dateKey) ?? { outages: 0, latencySum: 0, latencyCount: 0 };
      entry.latencySum += point.latencyMs;
      entry.latencyCount += 1;
      byDay.set(dateKey, entry);
    }
    for (const outage of outages) {
      const dateKey = new Date(outage.startMs).toISOString().slice(0, 10);
      const entry = byDay.get(dateKey) ?? { outages: 0, latencySum: 0, latencyCount: 0 };
      entry.outages += 1;
      byDay.set(dateKey, entry);
    }
    return {
      range,
      points,
      p50LatencyMs: percentile(0.5),
      p95LatencyMs: percentile(0.95),
      uptimeDays: [...byDay.entries()].map(([dateKey, entry]) => ({
        dateKey,
        uptimePct: entry.outages === 0 ? 100 : Math.max(0, 100 - entry.outages),
        outageCount: entry.outages,
        avgLatencyMs: entry.latencyCount ? entry.latencySum / entry.latencyCount : 0,
      })),
      usedDataGb: 0,
    };
  };

  registerIpcHandlers(
    {
      [NETWORK_LATEST]: async () => ok(latest),
      [NETWORK_HISTORY]: (input) => ok(history((input as { range: NetworkRange }).range)),
      [NETWORK_OUTAGES]: (input) => {
        const cutoff = cutoffFor((input as { range: NetworkRange }).range, Date.now());
        const rows = engine.listOutages().filter((outage) => outage.startMs >= cutoff);
        const mapped: NetworkOutage[] = rows.map((outage) => ({
          id: `out-${outage.startMs}`,
          startMs: outage.startMs,
          endMs: outage.endMs,
          durationMs: outage.durationMs,
          cause: 'unknown',
          targetsFailed: outage.targetsFailed,
        }));
        return ok(mapped);
      },
      [NETWORK_LOG]: (input) => {
        const filter = (input as { filter?: string }).filter ?? 'all';
        const entries: NetworkLogEntry[] = [];
        if (filter === 'all' || filter === 'tests' || filter === 'failed') {
          for (const test of engine.listTests(100)) {
            entries.push({
              id: `test-${test.timestampMs}`,
              timestamp: test.timestampMs,
              kind: test.status === 'failed' ? 'speedtest-failed' : 'speedtest',
              title: test.status === 'failed' ? 'Speed test failed' : 'Speed test',
              detail: test.detail ?? '',
              downMbps: test.downloadMbps,
              upMbps: test.uploadMbps,
              latencyMs: test.pingMs,
              lossPct: null,
            });
          }
        }
        if (filter === 'all' || filter === 'outages') {
          for (const outage of engine.listOutages()) {
            entries.push({
              id: `out-${outage.startMs}`,
              timestamp: outage.startMs,
              kind: 'outage',
              title: 'Network outage',
              detail: `Targets: ${outage.targetsFailed.join(', ')}`,
              downMbps: null, upMbps: null, latencyMs: null, lossPct: null,
            });
          }
        }
        entries.sort((a, b) => b.timestamp - a.timestamp);
        return ok(entries);
      },
      [NETWORK_SETTINGS_GET]: async () => ok(await readSettings()),
      [NETWORK_SETTINGS_SET]: async (input) => {
        const patch = (input as { patch: Partial<NetworkSettings> }).patch;
        const next = { ...(await readSettings()), ...patch };
        await kv.set(SETTINGS_KEY, next);
        options.send(NETWORK_STATE, { ok: true });
        return ok(next);
      },
      [NETWORK_CONSENT_GET]: async () => {
        const res = await kv.get<{ granted: boolean; at: number | null }>(CONSENT_KEY);
        return ok(res.ok && res.value ? res.value : { granted: false, at: null });
      },
      [NETWORK_CONSENT_SET]: async (input) => {
        const granted = (input as { granted: boolean }).granted;
        const value = { granted, at: granted ? Date.now() : null };
        await kv.set(CONSENT_KEY, value);
        return ok(value);
      },
      [NETWORK_SPEEDTEST]: async () => {
        if (options.runSpeedTest) return options.runSpeedTest();
        return { ok: false, error: { code: 'UNKNOWN', message: 'Speed-test engine not available yet.', retryable: true } };
      },
    },
    {
      ipcMain: options.ipcMain,
      appPermissions: new Set<'storage' | 'network.probe'>(['storage', 'network.probe']),
    },
  );

  return {
    publishPulse(sample) {
      latest = sample;
      options.send(NETWORK_PULSE, ok(sample));
    },
    publishState() {
      options.send(NETWORK_STATE, { ok: true });
    },
    publishProgress(payload) {
      options.send(NETWORK_PROGRESS, payload);
    },
    getLatest: () => latest,
  };
}
