// Phase 8g — the same ConsoleService contract must pass for mock and real.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CONSOLE_CANCEL,
  CONSOLE_CHECKPOINT,
  CONSOLE_PICK_FOLDER,
  CONSOLE_PREFLIGHT,
  CONSOLE_PROJECT_REGISTER,
  CONSOLE_PROJECT_REMOVE,
  CONSOLE_PROJECTS_LIST,
  CONSOLE_RUN,
  CONSOLE_RUN_EVENT,
  type ConsoleProject,
} from '@/contract/consoleEngine';
import { MockStorageService } from '@/services/storage/storage.mock';
import { MockConsoleService } from '@/services/console/console.mock';
import { RealConsoleService, type ConsoleTransport } from '@/services/console/console.real';
import type { ConsoleService } from '@/services/console/console.types';

async function assertContract(service: ConsoleService): Promise<void> {
  const interpreted = await service.interpret('git status');
  expect(interpreted.ok).toBe(true);
  if (interpreted.ok && interpreted.value.status === 'matched') {
    const preflight = await service.preflight(interpreted.value.plan);
    expect(preflight.ok).toBe(true);
  }
  expect(service.getProjects().length).toBeGreaterThan(0);
  expect((await service.refreshProjects()).ok).toBe(true);
  expect((await service.getHistory()).ok).toBe(true);
  expect((await service.createCheckpoint(service.getProjects()[0]!.id)).ok).toBe(true);
  expect((await service.togglePinHistory('missing-id')).ok).toBe(true);
  expect((await service.clearHistory()).ok).toBe(true);
}

function fakeTransport(project: ConsoleProject): ConsoleTransport {
  return {
    async invoke<T>(channel: string): Promise<T> {
      if (channel === CONSOLE_PROJECTS_LIST) return { projects: [project] } as T;
      if (channel === CONSOLE_PICK_FOLDER) return { canceled: true, path: null } as T;
      if (channel === CONSOLE_PROJECT_REGISTER) return { ok: false, message: 'canceled' } as T;
      if (channel === CONSOLE_PROJECT_REMOVE) return { ok: false } as T;
      if (channel === CONSOLE_PREFLIGHT) return { ok: true, cwd: project.path } as T;
      if (channel === CONSOLE_CHECKPOINT) {
        return {
          ok: true,
          checkpoint: {
            id: 'checkpoint-test',
            project: project.id,
            createdAt: 1,
            label: 'local checkpoint',
          },
        } as T;
      }
      if (channel === CONSOLE_RUN) return { ok: true, runId: 'run-test' } as T;
      if (channel === CONSOLE_CANCEL) return { canceled: true } as T;
      throw new Error(`Unexpected channel ${channel}`);
    },
    on<T>(channel: string): () => void {
      void channel;
      void (undefined as T);
      return () => undefined;
    },
  };
}

function tempProject(): ConsoleProject {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-console-contract-'));
  return {
    id: 'oja',
    name: 'Oja',
    path: root,
    stack: 'React + Vite',
    localPathHint: 'oja',
    devCommand: 'npm run dev',
    aliases: ['oja'],
    scripts: {
      dev: 'npm run dev',
      build: 'npm run build',
      test: 'npm test',
      lint: 'npm run lint',
      install: 'npm install',
    },
  };
}

describe('ConsoleService contract (Phase 8g)', () => {
  it('passes with MockConsoleService', async () => {
    await assertContract(new MockConsoleService(() => new MockStorageService()));
  });

  it('passes with RealConsoleService', async () => {
    const project = tempProject();
    await assertContract(new RealConsoleService(fakeTransport(project)));
  });

  it('streams main-process events through the real service', async () => {
    const project = tempProject();
    const listeners = new Set<(event: unknown) => void>();
    const transport: ConsoleTransport = {
      async invoke<T>(channel: string): Promise<T> {
        if (channel === CONSOLE_PROJECTS_LIST) return { projects: [project] } as T;
        if (channel === CONSOLE_RUN) {
          queueMicrotask(() => {
            for (const listener of listeners) {
              listener({ runId: 'run-test', type: 'line', stream: 'stdout', text: 'hello' });
              listener({ runId: 'run-test', type: 'done', exitCode: 0 });
            }
          });
          return { ok: true, runId: 'run-test' } as T;
        }
        throw new Error(`Unexpected channel ${channel}`);
      },
      on<T>(channel: string, callback: (payload: T) => void): () => void {
        if (channel !== CONSOLE_RUN_EVENT) return () => undefined;
        const listener = callback as (event: unknown) => void;
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const service = new RealConsoleService(transport, { initialProjects: [project] });
    const interpreted = await service.interpret('start the dev server for oja');
    expect(interpreted.ok && interpreted.value.status).toBe('matched');
    if (!interpreted.ok || interpreted.value.status !== 'matched') return;

    const lines: string[] = [];
    const handle = service.run(interpreted.value.plan, (event) => {
      if (event.type === 'line') lines.push(event.line.text);
    });
    const result = await handle.done;
    expect(result.ok).toBe(true);
    expect(lines).toEqual(['hello']);
  });
});
