// Soren — Electron main process (Stage B, Phase 6a).
//
// Responsibilities (Phase 6a):
//  - single-instance lock; second launch focuses the first window
//  - app.setAppUserModelId (required for Windows notifications)
//  - crash/unhandledRejection logging to a rotating file in userData/logs
//  - window state persistence via `windowState.ts`
//  - creates the Stage A BrowserWindow (secure config per docs/CSP_NOTES.md)
//
// The real engine services (NetPulse/Console/etc.) start later (6g ServiceSupervisor).

import { app, BrowserWindow } from 'electron';
import { setElectronUserData } from '@/core/paths';
import { startCrashLogging } from './crash/crashLogging';
import { createWindow } from './window/createWindow';
import { readWindowState, saveWindowState, setMainWindow } from './window/windowState';

// Stable AppUserModelId: required for Windows Action Center notifications,
// same in dev and prod (Phase 6a).
app.setAppUserModelId('com.tobil.soren');

// Single instance: the second launch focuses the first window.
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;

app.on('second-instance', () => {
  mainWindow?.show();
  mainWindow?.focus();
});

app.whenReady().then(() => {
  // Single source of truth for app data dirs — set before any service reads a path.
  setElectronUserData(app.getPath('userData'));
  startCrashLogging();

  const { x, y, width, height } = readWindowState();
  mainWindow = createWindow({ x, y, width, height });
  setMainWindow(mainWindow);
  saveWindowState(mainWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
