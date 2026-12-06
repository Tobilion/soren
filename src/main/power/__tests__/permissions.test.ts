// Phase 10a — a power tool cannot register or invoke an action it did not declare.

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { IpcMain } from 'electron';
import { declareChannel } from '@/contract/ipc';
import {
  POWER_TOOL_IDS,
  POWER_TOOL_PERMISSIONS,
  declaredPowerToolPermissions,
} from '@/contract/powerTools';
import { registerIpcHandlers } from '../../ipc/ipcMainBridge';
import {
  PowerToolPermissionError,
  assertPowerToolPermission,
  registerPowerToolIpc,
} from '../registerPowerToolIpc';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function fakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

const readChannel = declareChannel('power-test:read', z.object({ path: z.string() }), {
  permissions: ['fs.read'],
  purpose: 'test-only read channel',
});
const writeChannel = declareChannel('power-test:write', z.object({ path: z.string() }), {
  permissions: ['fs.write'],
  purpose: 'test-only write channel',
});

describe('power tool permissions (Phase 10a)', () => {
  it('declares a least-privilege permission set for every power tool', () => {
    for (const tool of POWER_TOOL_IDS) {
      expect(declaredPowerToolPermissions(tool)).toEqual(POWER_TOOL_PERMISSIONS[tool]);
      expect(POWER_TOOL_PERMISSIONS[tool].length).toBeGreaterThan(0);
    }
  });

  it('registers a channel only when its permissions are declared by the tool', async () => {
    const fake = fakeIpcMain();
    registerPowerToolIpc(
      'logs',
      {
        [readChannel.channel]: async (input) => input,
      },
      { ipcMain: fake },
    );
    const handler = fake.handlers.get(readChannel.channel);
    expect(handler).toBeDefined();
    await expect(handler?.({}, { path: 'C:\\logs\\app.log' })).resolves.toEqual({
      path: 'C:\\logs\\app.log',
    });
  });

  it('rejects an undeclared action before a handler exists', () => {
    expect(() =>
      registerPowerToolIpc(
        'logs',
        {
          [writeChannel.channel]: async () => ({ ok: true }),
        },
        { ipcMain: fakeIpcMain() },
      ),
    ).toThrow(/does not declare fs.write/);
  });

  it('denies invocation when the declared set does not contain the channel permission', async () => {
    const fake = fakeIpcMain();
    // The wrapper refuses this at registration, so exercise the bridge with the
    // same declared set to prove the runtime check also denies the call.
    registerIpcHandlers(
      { [readChannel.channel]: async () => ({ ok: true }) },
      { ipcMain: fake, appPermissions: new Set(POWER_TOOL_PERMISSIONS.ports) },
    );
    await expect(fake.handlers.get(readChannel.channel)?.({}, { path: 'x' })).rejects.toThrow(
      /missing required permission/,
    );
  });

  it('asserts privileged actions against the tool declaration', () => {
    expect(() => assertPowerToolPermission('logs', 'fs.write')).toThrow(PowerToolPermissionError);
    expect(() => assertPowerToolPermission('logs', 'fs.read')).not.toThrow();
    expect(() => assertPowerToolPermission('secrets', 'fs.write')).not.toThrow();
    expect(() => assertPowerToolPermission('ports', 'process.spawn')).not.toThrow();
  });
});
