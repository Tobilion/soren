// Soren — main-process IPC registration (Phase 6b).
//
// Every registered channel is: declared in `src/contract/ipc.ts` (input + output schemas,
// required permissions), validated on the main side (input via `validateChannelInput`,
// output via `validateChannelOutput`), and permission-checked per invoking App.

import { ipcMain, type IpcMain } from 'electron';
import { getElectronUserData } from '@/core/paths';
import { type Permission } from '@/contract/permissions';
import { assertChannelPermissions, IPC_SCHEMAS, validateChannelInput, validateChannelOutput, type SorenIpcHandlers } from '@/contract/ipc';

export interface RegisterIpcOptions {
  ipcMain?: IpcMain;
  /** Permissions the requesting App must declare (from AppDefinition.manifest.permissions). */
  appPermissions: ReadonlySet<Permission>;
}

export function registerIpcHandlers(handlers: SorenIpcHandlers, options: RegisterIpcOptions): void {
  const main = options.ipcMain ?? ipcMain;
  const permissions = options.appPermissions;
  const userDataDir = getElectronUserData() ?? '';
  for (const [channel, handler] of Object.entries(handlers)) {
    const def = IPC_SCHEMAS[channel];
    if (!def) throw new Error(`IPC channel not declared: ${channel}`);
    main.handle(channel, async (_event, rawInput) => {
      const input = validateChannelInput(channel, rawInput);
      assertChannelPermissions(channel, { userDataDir, permissions });
      const result = await handler(input, { userDataDir, permissions });
      return validateChannelOutput(channel, result);
    });
  }
}
