// Phase 10c — main-process port manager IPC.

import {
  PORTS_INSPECT,
  PORTS_KILL,
  PORTS_LIST,
  type PortInspectResponse,
  type PortKillResponse,
  type PortsListResponse,
} from '@/contract/powerPorts';
import { createPortsService, type PortsService } from '@/engines/ports/processes';
import { registerPowerToolIpc, type RegisterPowerToolIpcOptions } from './registerPowerToolIpc';

export interface PortsIpcDeps extends RegisterPowerToolIpcOptions {
  ports?: PortsService;
}

export function registerPortsIpcHandlers(deps: PortsIpcDeps = {}): void {
  const ports = deps.ports ?? createPortsService();

  registerPowerToolIpc(
    'ports',
    {
      [PORTS_LIST]: async (): Promise<PortsListResponse> => {
        try {
          const result = await ports.list();
          return { ok: true, ...result };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : String(error),
          };
        }
      },
      [PORTS_INSPECT]: async (input): Promise<PortInspectResponse> => {
        try {
          const process = await ports.inspect((input as { pid: number }).pid);
          if (!process) return { ok: false, message: 'Process is no longer running.' };
          return { ok: true, process };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : String(error),
          };
        }
      },
      [PORTS_KILL]: async (input): Promise<PortKillResponse> => {
        const payload = input as { pid: number; expectedName: string; expectedPath?: string | null };
        try {
          return await ports.kill(payload);
        } catch (error) {
          return {
            ok: false,
            code: 'FAILED',
            message: error instanceof Error ? error.message : String(error),
          };
        }
      },
    },
    { ipcMain: deps.ipcMain },
  );
}
