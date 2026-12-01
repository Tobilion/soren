// Service supervisor (Phase 6g).
//
// Engines start in utility processes AFTER the renderer's first paint. The supervisor
// owns their lifecycle: start timeout, crash restart with capped exponential backoff,
// Retry, and a single stopAll() used by the app's quit path. A failed engine only
// changes its own status — it never blocks or crashes the shell.

import type { ServiceStatus, SupervisedServiceId } from '@/contract/serviceStatus';
import { logMainEvent } from '../crash/crashLogging';

export interface ServiceChild {
  kill(): void;
  on(event: 'exit', cb: (code: number | null) => void): void;
  on(event: 'error', cb: (error: Error) => void): void;
  on(event: 'message', cb: (message: unknown) => void): void;
}

interface Entry {
  status: ServiceStatus;
  child: ServiceChild | null;
  timeout: ReturnType<typeof setTimeout> | null;
  restart: ReturnType<typeof setTimeout> | null;
  attempts: number;
  logs: string[];
}

export const DEFAULT_START_TIMEOUT_MS = 15_000;
export const DEFAULT_BACKOFF_BASE_MS = 1_000;
export const DEFAULT_BACKOFF_MAX_MS = 30_000;
export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEFAULT_LOG_TAIL = 8;

export interface ServiceSupervisorOptions {
  ids: readonly string[];
  spawn: (id: string) => ServiceChild;
  now?: () => number;
  timeoutMs?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  maxAttempts?: number;
  logTail?: number;
  onStatus?: (statuses: ServiceStatus[]) => void;
}

export interface ServiceSupervisor {
  start(id: string): void;
  startAll(): void;
  retry(id: string): void;
  stopAll(): void;
  getStatuses(): ServiceStatus[];
  getStatus(id: string): ServiceStatus | null;
  getLogTail(id: string): string[];
}

export function createServiceSupervisor(options: ServiceSupervisorOptions): ServiceSupervisor {
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_START_TIMEOUT_MS;
  const backoffBase = options.backoffBaseMs ?? DEFAULT_BACKOFF_BASE_MS;
  const backoffMax = options.backoffMaxMs ?? DEFAULT_BACKOFF_MAX_MS;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const logTail = options.logTail ?? DEFAULT_LOG_TAIL;

  const entries = new Map<string, Entry>();
  for (const id of options.ids) {
    entries.set(id, {
      status: { id, state: 'stopped', since: now(), retryable: false },
      child: null,
      timeout: null,
      restart: null,
      attempts: 0,
      logs: [],
    });
  }

  function emit(): void {
    options.onStatus?.(supervisor.getStatuses());
  }

  function setState(id: string, patch: Partial<ServiceStatus>): void {
    const entry = entries.get(id);
    if (!entry) return;
    entry.status = { ...entry.status, ...patch, since: patch.state ? now() : entry.status.since };
    logMainEvent(`Service ${id}: ${entry.status.state}${entry.status.detail ? ` — ${entry.status.detail}` : ''}`);
    emit();
  }

  function clearTimers(entry: Entry): void {
    if (entry.timeout) clearTimeout(entry.timeout);
    if (entry.restart) clearTimeout(entry.restart);
    entry.timeout = null;
    entry.restart = null;
  }

  function fail(id: string, detail: string): void {
    const entry = entries.get(id);
    if (!entry) return;
    clearTimers(entry);
    try {
      entry.child?.kill();
    } catch {
      // A child that is already gone needs no kill.
    }
    entry.child = null;
    setState(id, { state: 'failed', detail: detail.slice(-2_000), retryable: true });
  }

  function start(id: string, force = false): void {
    const entry = entries.get(id);
    if (!entry || (!force && (entry.status.state === 'starting' || entry.status.state === 'ready'))) return;
    if (entry.restart) {
      clearTimeout(entry.restart);
      entry.restart = null;
    }
    entry.attempts += 1;
    setState(id, {
      state: 'starting',
      detail: entry.attempts > 1 ? `attempt ${entry.attempts}/${maxAttempts}` : undefined,
      retryable: false,
    });

    let child: ServiceChild;
    try {
      child = options.spawn(id);
    } catch (error) {
      fail(id, `spawn failed: ${(error as Error).message}`);
      return;
    }
    entry.child = child;

    child.on('message', (message) => {
      const data = message as { type?: string; line?: string; detail?: string };
      if (data?.type === 'ready' && entry.timeout) {
        clearTimeout(entry.timeout);
        entry.timeout = null;
      }
      if (entry.status.state !== 'starting') return;
      if (data?.type === 'log' && typeof data.line === 'string') {
        entry.logs.push(data.line);
        if (entry.logs.length > logTail) entry.logs.shift();
      } else if (data?.type === 'degraded') {
        setState(id, { state: 'degraded', detail: data.detail ?? 'degraded' });
      } else if (data?.type === 'ready') {
        if (entry.timeout) clearTimeout(entry.timeout);
        entry.timeout = null;
        setState(id, { state: 'ready', detail: data.detail ?? undefined, retryable: false });
      }
    });

    child.on('error', (error) => {
      if (entry.status.state === 'starting') fail(id, `child error: ${error.message}`);
    });

    child.on('exit', (code) => {
      if (entry.status.state !== 'starting') return;
      entry.child = null;
      if (entry.timeout) clearTimeout(entry.timeout);
      entry.timeout = null;
      if (entry.attempts < maxAttempts) {
        const delay = Math.min(backoffBase * 2 ** (entry.attempts - 1), backoffMax);
        setState(id, {
          state: 'degraded',
          detail: `exited (${code ?? 'unknown'}); restarting in ${delay}ms`,
        });
        entry.restart = setTimeout(() => start(id), delay);
      } else {
        fail(id, `exited (${code ?? 'unknown'}) after ${entry.attempts} attempts: ${entry.logs.join(' | ')}`);
      }
    });

    entry.timeout = setTimeout(() => {
      if (entry.status.state !== 'starting') return;
      fail(id, `start timed out after ${timeoutMs}ms: ${entry.logs.join(' | ')}`);
    }, timeoutMs);
  }

  const supervisor: ServiceSupervisor = {
    start,
    startAll() {
      for (const id of options.ids) start(id);
    },
    retry(id) {
      const entry = entries.get(id);
      if (!entry) return;
      clearTimers(entry);
      try {
        entry.child?.kill();
      } catch {
        // Ignore: the process is already gone.
      }
      entry.child = null;
      entry.attempts = 0;
      start(id, true);
    },
    stopAll() {
      for (const entry of entries.values()) {
        clearTimers(entry);
        try {
          entry.child?.kill();
        } catch {
          // Ignore: shutdown must not throw.
        }
        entry.child = null;
        entry.status = { ...entry.status, state: 'stopped', since: now(), retryable: false };
      }
      emit();
    },
    getStatuses() {
      return [...entries.values()].map((entry) => ({ ...entry.status }));
    },
    getStatus(id) {
      const entry = entries.get(id);
      return entry ? { ...entry.status } : null;
    },
    getLogTail(id) {
      return [...(entries.get(id)?.logs ?? [])];
    },
  };

  return supervisor;
}

export type { SupervisedServiceId };
