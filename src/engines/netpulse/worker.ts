// Phase 7b — NetPulse utility process entry. Receives probe/poll commands from
// main and performs real OS ping + TCP/HTTPS fallbacks (no shell, no admin).

import { SqliteStore } from '@/core/storage/sqliteStore';
import { createNetpulseStorage } from './storage';
import { probeWithFallback, pingArgs, runOsPing, type ProbeResult } from './probes';

export interface ProbeObservation {
  target: string;
  ok: boolean;
  pingMs?: number | null;
  minMs?: number | null;
  maxMs?: number | null;
  averageMs?: number | null;
  lossPct?: number | null;
  sent?: number;
  received?: number;
}

export interface ProbeTargetResult extends ProbeObservation {
  ping: Awaited<ReturnType<typeof runOsPing>>;
  fallback: ProbeResult;
}

export interface PollTickMessage {
  type: 'poll-tick';
  timestampMs: number;
  targets: ProbeObservation[];
}

type IncomingMessage =
  | { type: 'probe'; target: string }
  | { type: 'poll-start'; targets: string[]; intervalMs?: number }
  | { type: 'poll-stop' }
  | { type: 'speedtest-result'; timestampMs: number; status: 'ok' | 'failed' | 'partial'; downloadMbps: number | null; uploadMbps: number | null; pingMs: number | null; detail: string | null };

const port = process.parentPort;
let timer: ReturnType<typeof setInterval> | null = null;
const dbFile = process.env.SOREN_DB_FILE;
const storage = dbFile ? createNetpulseStorage(SqliteStore.open(dbFile)) : null;

function observation(result: ProbeTargetResult): ProbeObservation {
  const ping = result.ping;
  return {
    target: result.target,
    ok: result.ok,
    pingMs: ping?.averageMs ?? null,
    minMs: ping?.minMs ?? null,
    maxMs: ping?.maxMs ?? null,
    averageMs: ping?.averageMs ?? null,
    lossPct: ping?.lossPct ?? null,
    sent: ping?.sent,
    received: ping?.received,
  };
}

function persistSample(timestampMs: number, result: ProbeTargetResult): void {
  if (!storage) return;
  const ping = result.ping;
  storage.insertSample({
    timestampMs,
    pingMs: ping?.averageMs ?? null,
    jitterMs: null,
    lossPct: ping?.lossPct ?? null,
    server: result.target,
    engine: result.fallback.via,
  });
}

async function probeTargets(targets: string[]): Promise<ProbeTargetResult[]> {
  return Promise.all(
    targets.map(async (target) => {
      const result = await probeWithFallback(target);
      return {
        ...observation({ target, ok: (result.ping !== null && result.ping.lossPct < 100) || result.fallback.ok, ping: result.ping, fallback: result.fallback }),
        ping: result.ping,
        fallback: result.fallback,
      };
    }),
  );
}

function post(message: unknown): void {
  port?.postMessage(message);
}

port?.on('message', (event: { data: unknown }) => {
  const message = event.data as IncomingMessage;
  if (message.type === 'probe') {
    void probeTargets([message.target]).then((results) => post({ type: 'probe-result', result: results[0] }));
    return;
  }
  if (message.type === 'poll-start') {
    if (timer) clearInterval(timer);
    const intervalMs = Math.max(1_000, message.intervalMs ?? 5_000);
    void probeTargets(message.targets).then((results) => {
      const timestampMs = Date.now();
      for (const result of results) persistSample(timestampMs, result);
      post({ type: 'poll-tick', timestampMs, targets: results.map(observation) } satisfies PollTickMessage);
    });
    timer = setInterval(() => {
      void probeTargets(message.targets).then((results) => {
        const timestampMs = Date.now();
        for (const result of results) persistSample(timestampMs, result);
        post({ type: 'poll-tick', timestampMs, targets: results.map(observation) } satisfies PollTickMessage);
      });
    }, intervalMs);
    return;
  }
  if (message.type === 'speedtest-result') {
    storage?.insertTest({
      timestampMs: message.timestampMs,
      status: message.status,
      downloadMbps: message.downloadMbps,
      uploadMbps: message.uploadMbps,
      pingMs: message.pingMs,
      detail: message.detail,
      engine: 'speedtest',
    });
    port?.postMessage({ type: 'test-saved', timestampMs: message.timestampMs });
    return;
  }
  if (message.type === 'poll-stop' && timer) {
    clearInterval(timer);
    timer = null;
  }
});

// Exported for characterization tests; no side effects on import in Node.
export const netpulseWorkerInternals = { probeTargets, pingArgs };
export type { IncomingMessage };
