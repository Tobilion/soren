// End-to-end test of the storage IPC channels through the real bridge with a fake
// IpcMain: request validation, response validation, and Result passthrough (6c).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IpcMain } from 'electron';
import { SqliteStore } from '@/core/storage/sqliteStore';
import type { StorageService } from '@/contract/services';
import { ok } from '@/contract/result';
import { createElectronStorage } from '../electronStorage';
import { registerStorageIntegrityHandlers, registerStorageIpcHandlers } from '../electronStorageIpc';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();

  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function makeFakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

function invoke(fake: FakeIpcMain, channel: string, input: unknown): Promise<unknown> {
  const handler = fake.handlers.get(channel);
  if (!handler) throw new Error(`No handler registered for ${channel}`);
  return handler({}, input);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-storage-ipc-'));
const store = SqliteStore.open(path.join(dir, 'soren.db'));

describe('storage IPC channels (Phase 6c)', () => {
  it('round-trips a value through storage:set and storage:get', async () => {
    const fake = makeFakeIpcMain();
    registerStorageIpcHandlers(createElectronStorage(store), { ipcMain: fake });

    const setResult = await invoke(fake, 'storage:set', { key: 'notes:ipc-1', value: { n: 7 } });
    expect(setResult).toEqual({ ok: true, value: undefined });

    const getResult = await invoke(fake, 'storage:get', { key: 'notes:ipc-1' });
    expect(getResult).toEqual({ ok: true, value: { n: 7 } });
  });

  it('rejects invalid requests before touching storage', async () => {
    const fake = makeFakeIpcMain();
    registerStorageIpcHandlers(createElectronStorage(store), { ipcMain: fake });

    await expect(invoke(fake, 'storage:get', { key: '' })).rejects.toThrow('Invalid input');
    await expect(invoke(fake, 'storage:set', { key: 'x', value: () => 1 })).rejects.toThrow(
      'Invalid input',
    );
    await expect(invoke(fake, 'storage:keys', { prefix: 5 })).rejects.toThrow('Invalid input');
  });

  it('rejects a service response that does not match the response schema', async () => {
    const brokenService = {
      get: async () => ok({ ok: true, value: () => undefined }),
      set: async () => ok(undefined),
      remove: async () => ok(undefined),
      keys: async () => ok([]),
      clear: async () => ok(undefined),
    } as unknown as StorageService;
    const fake = makeFakeIpcMain();
    registerStorageIpcHandlers(brokenService, { ipcMain: fake });

    await expect(invoke(fake, 'storage:get', { key: 'any' })).rejects.toThrow('Invalid output');
  });
});

describe('storage:integrity channel (on-demand, Phase 6c fix)', () => {
  it('returns { result, durationMs }', async () => {
    const fake = makeFakeIpcMain();
    const store = SqliteStore.open(path.join(os.tmpdir(), 'soren-integrity-test.db'));
    try {
      registerStorageIntegrityHandlers(store, { ipcMain: fake });
      const result = await invoke(fake, 'storage:integrity', {});
      expect(result).toMatchObject({ result: expect.any(String), durationMs: expect.any(Number) });
    } finally {
      store.close();
    }
  });
});
