// DND ownership tests (Phase 6e, item 5): main persists the flag, serves it over
// IPC and broadcasts changes; the renderer only mirrors the value.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IpcMain } from 'electron';
import { DND_GET_CHANNEL, DND_SET_CHANNEL } from '@/contract/dnd';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '@/main/storage/electronStorage';
import { createDndController, registerDndIpcHandlers } from '../dnd';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function fakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

function newStorage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-dnd-'));
  return createElectronStorage(SqliteStore.open(path.join(dir, 'soren.db')));
}

describe('main-owned Do-not-disturb (Phase 6e item 5)', () => {
  it('starts disabled and persists an enabled value', async () => {
    const storage = newStorage();
    const controller = await createDndController(storage);
    expect(controller.isEnabled()).toBe(false);

    await controller.setEnabled(true);
    expect(controller.isEnabled()).toBe(true);

    const reopened = await createDndController(storage);
    expect(reopened.isEnabled()).toBe(true);
  });

  it('notifies listeners on change and supports unsubscribe', async () => {
    const controller = await createDndController(newStorage());
    const seen: boolean[] = [];
    const unsub = controller.onChange((enabled) => seen.push(enabled));
    await controller.setEnabled(true);
    await controller.setEnabled(false);
    unsub();
    await controller.setEnabled(true);
    expect(seen).toEqual([true, false]);
  });

  it('serves dnd:get / dnd:set over validated IPC', async () => {
    const controller = await createDndController(newStorage());
    const ipc = fakeIpcMain();
    registerDndIpcHandlers(controller, { ipcMain: ipc });

    expect(await ipc.handlers.get(DND_GET_CHANNEL)?.({}, {})).toEqual({ enabled: false });
    expect(await ipc.handlers.get(DND_SET_CHANNEL)?.({}, { enabled: true })).toEqual({ enabled: true });
    expect(await ipc.handlers.get(DND_GET_CHANNEL)?.({}, {})).toEqual({ enabled: true });
    await expect(ipc.handlers.get(DND_SET_CHANNEL)?.({}, { enabled: 'yes' })).rejects.toThrow();
  });
});
