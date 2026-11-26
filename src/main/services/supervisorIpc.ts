// Service status IPC handlers (Phase 6g).

import { SERVICES_RETRY_CHANNEL, SERVICES_STATUS_CHANNEL } from '@/contract/serviceStatus';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';
import type { ServiceSupervisor } from './supervisor';

export function registerServiceIpcHandlers(
  supervisor: ServiceSupervisor,
  options: { ipcMain?: Parameters<typeof registerIpcHandlers>[1]['ipcMain'] } = {},
): void {
  registerIpcHandlers(
    {
      [SERVICES_STATUS_CHANNEL]: async () => supervisor.getStatuses(),
      [SERVICES_RETRY_CHANNEL]: (input) => {
        supervisor.retry((input as { id: string }).id);
        return { ok: true as const };
      },
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<'process.spawn'>(['process.spawn']) },
  );
}
