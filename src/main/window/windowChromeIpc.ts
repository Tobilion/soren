// Soren — outer window chrome IPC (Phase 8h).
//
// The renderer cannot touch the BrowserWindow directly. These handlers let the
// shell keep the native Window Controls Overlay in step with the active theme and
// expose maximize state for the custom title bar.

import type { BrowserWindow, IpcMain } from 'electron';
import {
  WINDOW_STATE,
  WINDOW_TITLEBAR_OVERLAY,
  WINDOW_TOGGLE_MAXIMIZE,
  type TitleBarOverlayInput,
} from '@/contract/windowChrome';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';

export interface WindowChromeIpcOptions {
  /** Test seam: pass a fake IpcMain; production uses Electron's singleton. */
  ipcMain?: IpcMain;
}

function readState(win: BrowserWindow | null): { maximized: boolean; fullscreen: boolean } {
  if (!win || win.isDestroyed()) return { maximized: false, fullscreen: false };
  return { maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
}

export function registerWindowChromeIpcHandlers(
  getWindow: () => BrowserWindow | null,
  options: WindowChromeIpcOptions = {},
): void {
  registerIpcHandlers(
    {
      [WINDOW_TITLEBAR_OVERLAY]: (input) => {
        const win = getWindow();
        // Window Controls Overlay is a Windows/Linux feature; macOS draws its
        // native traffic lights over the same TopBar without a color overlay.
        if (win && !win.isDestroyed() && process.platform !== 'darwin') {
          win.setTitleBarOverlay(input as TitleBarOverlayInput);
        }
        return { ok: true as const };
      },
      [WINDOW_TOGGLE_MAXIMIZE]: () => {
        const win = getWindow();
        if (win && !win.isDestroyed()) {
          if (win.isMaximized()) win.unmaximize();
          else win.maximize();
        }
        return readState(win);
      },
      [WINDOW_STATE]: () => readState(getWindow()),
    },
    { ipcMain: options.ipcMain, appPermissions: new Set() },
  );
}
