// Phase 10d — incremental log watcher.
//
// `fs.watch` gives immediate updates and a polling interval acts as the
// fallback for filesystems where watch events are unreliable. Both are cleared
// by stop(), which the App lifecycle calls when the window is suspended or
// closed, so no timer keeps running in the background.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import type { LogEncoding, LogGroup, LogSnapshot } from '@/contract/powerLogs';
import { groupLogLines, parseLogText } from './parse';
import { buildLogSnapshot, createStreamDecoder, DEFAULT_TAIL_LINES } from './tail';

const DEFAULT_POLL_MS = 1500;
const DEFAULT_DEBOUNCE_MS = 120;
const DEFAULT_MAX_APPEND_BYTES = 2 * 1024 * 1024;

export type ResetReason = 'truncated' | 'rotated';

export interface LogWatcherOptions {
  file: string;
  maxLines?: number;
  pollMs?: number;
  debounceMs?: number;
  maxAppendBytes?: number;
  onAppend(groups: LogGroup[], addedLines: number): void;
  onReset(reason: ResetReason, snapshot: LogSnapshot): void;
  onError(message: string): void;
  watchFactory?: (file: string, onChange: () => void) => { close(): void };
  now?: () => number;
}

export interface LogWatcher {
  start(): Promise<LogSnapshot>;
  stop(): void;
}

interface WatchHandle {
  close(): void;
  on?(event: 'error', listener: () => void): void;
}

function defaultWatch(file: string, onChange: () => void): WatchHandle {
  return fs.watch(file, { persistent: false }, onChange);
}

async function readRange(file: string, start: number, length: number): Promise<Buffer> {
  const handle = await fsp.open(file, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, start);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export function createLogWatcher(options: LogWatcherOptions): LogWatcher {
  const maxLines = options.maxLines ?? DEFAULT_TAIL_LINES;
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const maxAppendBytes = options.maxAppendBytes ?? DEFAULT_MAX_APPEND_BYTES;
  const now = options.now ?? Date.now;

  let stopped = false;
  let position = 0;
  let encoding: LogEncoding = 'utf8';
  let decoder = createStreamDecoder('utf8');
  let lineCursor = 0;
  let carry = '';
  let lastIno = 0;
  let missing = false;
  let draining = false;
  let drainAgain = false;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let watchHandle: WatchHandle | null = null;

  const applySnapshot = (snapshot: LogSnapshot): void => {
    position = snapshot.size;
    encoding = snapshot.encoding;
    decoder = createStreamDecoder(encoding);
    lineCursor = snapshot.lines.at(-1)?.line ?? 0;
    carry = '';
    missing = false;
  };

  const rememberIno = async (): Promise<void> => {
    const stat = await fsp.stat(options.file).catch(() => null);
    lastIno = stat?.ino ?? 0;
  };

  const reset = async (reason: ResetReason): Promise<void> => {
    const snapshot = await buildLogSnapshot(options.file, maxLines, now);
    if (stopped) return;
    applySnapshot(snapshot);
    await rememberIno();
    if (!stopped) options.onReset(reason, snapshot);
  };

  const drainOnce = async (): Promise<void> => {
    const stat = await fsp.stat(options.file).catch(() => null);
    if (stopped) return;

    if (!stat) {
      if (!missing) {
        missing = true;
        position = 0;
        carry = '';
      }
      return;
    }
    if (missing) {
      missing = false;
      await reset('rotated');
      return;
    }
    if (lastIno !== 0 && stat.ino !== 0 && stat.ino !== lastIno) {
      lastIno = stat.ino;
      await reset('rotated');
      return;
    }
    if (stat.size < position) {
      await reset('truncated');
      return;
    }
    if (stat.size === position) return;
    if (stat.size - position > maxAppendBytes) {
      await reset('truncated');
      return;
    }

    const chunk = await readRange(options.file, position, stat.size - position);
    position = stat.size;
    const text = decoder.decode(chunk);
    const parts = (carry + text).split(/\r?\n/);
    carry = parts.pop() ?? '';
    if (parts.length === 0) return;

    const parsed = parseLogText(parts.join('\n'), lineCursor + 1);
    lineCursor += parts.length;
    if (parsed.length === 0) return;
    options.onAppend(groupLogLines(parsed), parsed.length);
  };

  const drain = async (): Promise<void> => {
    if (stopped) return;
    if (draining) {
      drainAgain = true;
      return;
    }
    draining = true;
    try {
      await drainOnce();
    } catch (error) {
      if (!stopped) {
        options.onError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      draining = false;
      if (drainAgain && !stopped) {
        drainAgain = false;
        void drain();
      }
    }
  };

  const schedule = (): void => {
    if (stopped || debounceTimer) return;
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void drain();
    }, debounceMs);
  };

  return {
    async start() {
      const snapshot = await buildLogSnapshot(options.file, maxLines, now);
      applySnapshot(snapshot);
      await rememberIno();

      try {
        watchHandle = (options.watchFactory ?? defaultWatch)(options.file, schedule);
        watchHandle.on?.('error', () => {
          watchHandle?.close();
          watchHandle = null;
        });
      } catch {
        // Polling below is the fallback; a watch failure is not fatal.
        watchHandle = null;
      }

      pollTimer = setInterval(() => void drain(), pollMs);
      return snapshot;
    },

    stop() {
      stopped = true;
      if (pollTimer) clearInterval(pollTimer);
      if (debounceTimer) clearTimeout(debounceTimer);
      pollTimer = null;
      debounceTimer = null;
      watchHandle?.close();
      watchHandle = null;
    },
  };
}
