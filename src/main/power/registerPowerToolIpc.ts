// Phase 10a — per-tool permission enforcement at the IPC boundary.
//
// `registerPowerToolIpc` rejects a handler whose channel requires a permission
// the tool did not declare. The declared set is also the set passed to the
// generic bridge, so a caller without the declaration is denied at invocation.

import type { Permission } from '@/contract/permissions';
import { IPC_SCHEMAS, type SorenIpcHandlers } from '@/contract/ipc';
import {
  POWER_TOOL_PERMISSIONS,
  type PowerToolId,
} from '@/contract/powerTools';
import { registerIpcHandlers, type RegisterIpcOptions } from '../ipc/ipcMainBridge';

export class PowerToolPermissionError extends Error {
  constructor(
    public readonly tool: PowerToolId,
    public readonly permission: Permission,
  ) {
    super(`Power tool '${tool}' did not declare the '${permission}' permission.`);
    this.name = 'PowerToolPermissionError';
  }
}

/** Throws before a privileged action when the tool's declaration does not cover it. */
export function assertPowerToolPermission(tool: PowerToolId, permission: Permission): void {
  if (!POWER_TOOL_PERMISSIONS[tool].includes(permission)) {
    throw new PowerToolPermissionError(tool, permission);
  }
}

export interface RegisterPowerToolIpcOptions {
  ipcMain?: RegisterIpcOptions['ipcMain'];
}

export function registerPowerToolIpc(
  tool: PowerToolId,
  handlers: SorenIpcHandlers,
  options: RegisterPowerToolIpcOptions = {},
): void {
  const declared = new Set<Permission>(POWER_TOOL_PERMISSIONS[tool]);
  for (const channel of Object.keys(handlers)) {
    const def = IPC_SCHEMAS[channel];
    if (!def) throw new Error(`IPC channel not declared: ${channel}`);
    const missing = def.requiredPermissions.filter((permission) => !declared.has(permission));
    if (missing.length > 0) {
      throw new Error(
        `Power tool '${tool}' does not declare ${missing.join(', ')} required by '${channel}'.`,
      );
    }
  }
  registerIpcHandlers(handlers, { ipcMain: options.ipcMain, appPermissions: declared });
}
