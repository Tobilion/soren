// Phase 7b — NetPulse utility process entry. Receives probe/poll commands from
// main and performs real OS ping + TCP/HTTPS fallbacks (no shell, no admin).

import { probeWithFallback, pingArgs, runOsPing, type ProbeResult } from './probes';

export interface ProbeTargetResult {
  target: string;
  ok: boolean;
  ping: Awaited<ReturnType<typeof runOsPing>>;
  fallback: ProbeResult;
}

export interface PollTickMessage {
  type: 'poll-tick';
  timestampMs: number;
  targets: Array<{ target: string; ok: boolean }>;
}

type IncomingMessage =
  | { type: 'probe'; target: string }
  | { type: 'poll-start'; targets: string[]; intervalMs?: number }
  | { type: 'poll-stop' };

const port = process.parentPort;
let timer: ReturnType<typeof setInterval> | null = null;

async function probeTargets(targets: string[]): Promise<ProbeTargetResult[]> {
  return Promise.all(
    targets.map(async (target) => {
      const result = await probeWithFallback(target);
      return {
        target,
        ok: (result.ping !== null && result.ping.lossPct < 100) || result.fallback.ok,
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
      const tick: PollTickMessage = {
        type: 'poll-tick',
        timestampMs: Date.now(),
        targets: results.map(({ target, ok }) => ({ target, ok })),
      };
      post(tick);
    });
    timer = setInterval(() => {
      void probeTargets(message.targets).then((results) => {
        post({
          type: 'poll-tick',
          timestampMs: Date.now(),
          targets: results.map(({ target, ok }) => ({ target, ok })),
        } satisfies PollTickMessage);
      });
    }, intervalMs);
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
