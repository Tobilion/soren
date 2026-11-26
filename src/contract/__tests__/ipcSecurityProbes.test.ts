// Phase 6 audit — Step 4 IPC security probes.
// Path traversal, oversized payloads, wrong types and undeclared channels must
// all be rejected at the IPC boundary before touching storage.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IpcMain } from 'electron';
import { validateChannelInput } from '@/contract/ipc';
import { storageKeyViolation } from '@/core/storage/keys';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '@/main/storage/electronStorage';
import { registerStorageIpcHandlers } from '@/main/storage/electronStorageIpc';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function harness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-ipc-security-'));
  const storage = createElectronStorage(SqliteStore.open(path.join(dir, 'soren.db')));
  const ipc = new FakeIpcMain() as unknown as IpcMain;
  registerStorageIpcHandlers(storage, { ipcMain: ipc });
  return { ipc: ipc as unknown as FakeIpcMain, storage };
}

describe('IPC security probes (Phase 6 audit)', () => {
  it('rejects path traversal and UNC-style keys', () => {
    const { ipc } = harness();
    expect(storageKeyViolation('../secret')).toMatch(/allowed set/);
    expect(storageKeyViolation('\\\\server\\share\\secret')).toMatch(/allowed set/);
    expect(storageKeyViolation('soren:../secret')).toMatch(/allowed set/);
    return Promise.all(
      ['../secret', '\\\\server\\share\\secret', 'soren:../secret'].map(async (key) => {
        const result = await ipc.handlers.get('storage:set')?.({}, { key, value: 'x' });
        expect(result).toMatchObject({ ok: false });
      }),
    );
  });

  it('rejects an oversized value before persisting', async () => {
    const { ipc, storage } = harness();
    const result = await ipc.handlers.get('storage:set')?.({}, {
      key: 'notes.oversized',
      value: 'a'.repeat(6 * 1024 * 1024),
    });
    expect(result).toMatchObject({ ok: false });
    const readBack = await storage.get('notes.oversized');
    expect(readBack.ok ? readBack.value : null).toBe(null);
  });

  it('rejects wrong-type payloads via Zod before the handler runs', async () => {
    const { ipc } = harness();
    expect(() => validateChannelInput('storage:get', { key: 42 })).toThrow(/Invalid input/);
    await expect(ipc.handlers.get('storage:get')?.({}, { key: 42 })).rejects.toThrow(/Invalid input/);
  });

  it('rejects an undeclared channel', () => {
    expect(() => validateChannelInput('bogus:payload', {})).toThrow(/not declared/);
  });
});
