// Service status IPC tests (Phase 6g).

import { describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { SERVICES_RETRY_CHANNEL, SERVICES_STATUS_CHANNEL } from '@/contract/serviceStatus';
import { registerServiceIpcHandlers } from '../supervisorIpc';
import type { ServiceSupervisor } from '../supervisor';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function fakeIpc(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

function fakeSupervisor() {
  return {
    getStatuses: () => [{ id: 'console', state: 'ready', since: 1, retryable: false }],
    retry: vi.fn(),
  } as unknown as ServiceSupervisor;
}

describe('service status IPC (Phase 6g)', () => {
  it('serves statuses and routes a validated retry to the supervisor', async () => {
    const ipc = fakeIpc();
    const supervisor = fakeSupervisor();
    registerServiceIpcHandlers(supervisor, { ipcMain: ipc });

    expect(await ipc.handlers.get(SERVICES_STATUS_CHANNEL)?.({}, {})).toEqual([
      { id: 'console', state: 'ready', since: 1, retryable: false },
    ]);
    expect(await ipc.handlers.get(SERVICES_RETRY_CHANNEL)?.({}, { id: 'console' })).toEqual({ ok: true });
    expect(supervisor.retry).toHaveBeenCalledWith('console');
    await expect(ipc.handlers.get(SERVICES_RETRY_CHANNEL)?.({}, { id: 42 })).rejects.toThrow();
  });
});
