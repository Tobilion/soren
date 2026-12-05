import { describe, expect, it, vi } from 'vitest';
import type { BrowserWindow, IpcMain } from 'electron';
import {
  WINDOW_STATE,
  WINDOW_TITLEBAR_OVERLAY,
  WINDOW_TOGGLE_MAXIMIZE,
} from '@/contract/windowChrome';
import { registerWindowChromeIpcHandlers } from '../windowChromeIpc';

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

function makeFakeIpcMain(): FakeIpcMain & IpcMain {
  return new FakeIpcMain() as unknown as FakeIpcMain & IpcMain;
}

function makeWindow(maximized = false): BrowserWindow {
  let isMaximized = maximized;
  return {
    isDestroyed: () => false,
    isMaximized: () => isMaximized,
    isFullScreen: () => false,
    maximize: vi.fn(() => {
      isMaximized = true;
    }),
    unmaximize: vi.fn(() => {
      isMaximized = false;
    }),
    setTitleBarOverlay: vi.fn(),
  } as unknown as BrowserWindow;
}

describe('outer window chrome IPC (Phase 8h)', () => {
  it('applies theme colors to the native title bar overlay', async () => {
    const fake = makeFakeIpcMain();
    const win = makeWindow();
    registerWindowChromeIpcHandlers(() => win, { ipcMain: fake });

    const handler = fake.handlers.get(WINDOW_TITLEBAR_OVERLAY);
    const result = await handler?.(
      {},
      { color: 'rgb(1, 2, 3)', symbolColor: 'rgb(4, 5, 6)', height: 36 },
    );

    expect(result).toEqual({ ok: true });
    expect(win.setTitleBarOverlay).toHaveBeenCalledWith({
      color: 'rgb(1, 2, 3)',
      symbolColor: 'rgb(4, 5, 6)',
      height: 36,
    });
  });

  it('toggles maximize and reports the outer window state', async () => {
    const fake = makeFakeIpcMain();
    const win = makeWindow();
    registerWindowChromeIpcHandlers(() => win, { ipcMain: fake });

    const toggle = fake.handlers.get(WINDOW_TOGGLE_MAXIMIZE);
    const state = fake.handlers.get(WINDOW_STATE);

    expect(await state?.({}, {})).toEqual({ maximized: false, fullscreen: false });
    expect(await toggle?.({}, {})).toEqual({ maximized: true, fullscreen: false });
    expect(win.maximize).toHaveBeenCalledTimes(1);
    expect(await toggle?.({}, {})).toEqual({ maximized: false, fullscreen: false });
    expect(win.unmaximize).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid overlay geometry before touching the window', async () => {
    const fake = makeFakeIpcMain();
    const win = makeWindow();
    registerWindowChromeIpcHandlers(() => win, { ipcMain: fake });

    await expect(
      fake.handlers.get(WINDOW_TITLEBAR_OVERLAY)?.(
        {},
        { color: '#fff', symbolColor: '#000', height: 5 },
      ),
    ).rejects.toThrow();
    expect(win.setTitleBarOverlay).not.toHaveBeenCalled();
  });
});
