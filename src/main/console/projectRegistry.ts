// Phase 8c — native folder picker (main process only).

import { dialog, type BrowserWindow } from 'electron';
import { CONSOLE_PICK_FOLDER } from '@/contract/consoleEngine';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';

export function registerConsoleRegistryIpcHandlers(
  options: { ipcMain?: Parameters<typeof registerIpcHandlers>[1]['ipcMain']; getWindow?: () => BrowserWindow | null } = {},
): void {
  registerIpcHandlers(
    {
      [CONSOLE_PICK_FOLDER]: async () => {
        const win = options.getWindow?.() ?? null;
        const result = win
          ? await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Register project folder' })
          : await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Register project folder' });
        return {
          canceled: result.canceled,
          path: result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]!,
        };
      },
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<'fs.read'>(['fs.read']) },
  );
}
