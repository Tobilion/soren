// Phase 8e/8g — main-process Console run manager.
//
// All command execution lives in main. The renderer receives only streamed
// events over IPC, and quitting the app cancels every active process tree.

import { randomUUID } from 'node:crypto';
import type { ConsoleRunEventPayload } from '@/contract/consoleEngine';
import { executePlan } from './executor';

export interface ConsoleRunManagerOptions {
  send: (event: ConsoleRunEventPayload) => void;
  execute?: typeof executePlan;
}

export interface ConsoleRunManager {
  start(
    cwd: string,
    command: string,
    options?: { timeoutMs?: number },
  ): { ok: true; runId: string } | { ok: false; message: string };
  cancel(runId: string): boolean;
  stopAll(): void;
  activeCount(): number;
}

export function createConsoleRunManager(options: ConsoleRunManagerOptions): ConsoleRunManager {
  const execute = options.execute ?? executePlan;
  const runs = new Map<string, ReturnType<typeof executePlan>>();
  const cancelled = new Set<string>();

  return {
    start(cwd, command, startOptions) {
      const runId = randomUUID();
      const buffers: Record<'stdout' | 'stderr', string> = { stdout: '', stderr: '' };

      const emitLine = (stream: 'stdout' | 'stderr', text: string): void => {
        options.send({
          runId,
          type: 'line',
          stream,
          text,
        });
      };

      const flush = (stream: 'stdout' | 'stderr', final: boolean): void => {
        const text = buffers[stream];
        if (!text) return;
        const parts = text.split(/\r?\n/);
        const remainder = parts.pop() ?? '';
        for (const part of parts) emitLine(stream, part);
        buffers[stream] = remainder;
        if (final && remainder) {
          emitLine(stream, remainder);
          buffers[stream] = '';
        }
      };

      let handle: ReturnType<typeof executePlan>;
      try {
        handle = execute(command, {
          cwd,
          timeoutMs: startOptions?.timeoutMs,
          onOutput: (text, stream) => {
            buffers[stream] += text;
            flush(stream, false);
          },
        });
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }

      runs.set(runId, handle);
      void handle.done.then((result) => {
        flush('stdout', true);
        flush('stderr', true);
        runs.delete(runId);
        cancelled.delete(runId);
        if (result.error) {
          options.send({ runId, type: 'error', message: result.error, exitCode: result.exitCode });
          return;
        }
        options.send({ runId, type: 'done', exitCode: result.exitCode });
      });

      return { ok: true, runId };
    },

    cancel(runId) {
      const handle = runs.get(runId);
      if (!handle) return false;
      if (cancelled.has(runId)) return true;
      cancelled.add(runId);
      handle.cancel();
      return true;
    },

    stopAll() {
      for (const [runId, handle] of runs) {
        if (cancelled.has(runId)) continue;
        cancelled.add(runId);
        handle.cancel();
      }
      runs.clear();
    },

    activeCount: () => runs.size,
  };
}
