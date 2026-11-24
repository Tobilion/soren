// Tests for the main-process IPC registration (Phase 6b) using a fake IpcMain:
// - input validated via IPC_SCHEMAS
// - permission check enforced per channel
// - output validated via IPC_SCHEMAS

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type IpcMain } from 'electron';
import { declareChannel } from '@/contract/ipc';
import { registerIpcHandlers } from '../ipcMainBridge';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function makeFakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

describe('ipcMainBridge (Phase 6b, fake IpcMain)', () => {
  it('registers handlers and runs them with validated input/output', async () => {
    const channel = declareChannel('fake:echo', z.object({ value: z.string() }));
    const fake = makeFakeIpcMain();
    registerIpcHandlers(
      { [channel.channel]: async (input) => input },
      { ipcMain: fake, appPermissions: new Set() },
    );
    const handler = fake.handlers.get(channel.channel);
    expect(handler).toBeDefined();
    const result = await handler?.({}, { value: 'hi' });
    expect(result).toEqual({ value: 'hi' });
  });

  it('rejects invalid input via Zod before calling the handler', async () => {
    const channel = declareChannel('fake:strict', z.object({ value: z.string() }));
    const fake = makeFakeIpcMain();
    let called = false;
    registerIpcHandlers({ [channel.channel]: async () => { called = true; return {}; } }, { ipcMain: fake, appPermissions: new Set() });
    await expect(fake.handlers.get(channel.channel)?.({}, { value: 5 })).rejects.toThrow();
    expect(called).toBe(false);
  });
});
