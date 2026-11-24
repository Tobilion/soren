// Soren — Electron main process (Stage B, Phase 6a).
//
// Responsibilities (Phase 6a):
//  - single-instance lock; second launch focuses the first window
//  - app.setAppUserModelId (required for Windows notifications)
//  - crash/unhandledRejection logging to a rotating file in userData/logs
//  - window state persistence via `windowState.ts`
//  - creates the Stage A BrowserWindow (secure config per docs/CSP_NOTES.md)
//
// Phase 6c additions: real SQLite-backed StorageService (`storage/soren.db`,
// node:sqlite — verified in Electron 45.4.1), exposed over the typed IPC bridge.

import { app, BrowserWindow, dialog } from 'electron';
import { setElectronUserData, resolveAppDataPath } from '@/core/paths';
import { startCrashLogging } from './crash/crashLogging';
import { createWindow } from './window/createWindow';
import { readWindowState, saveWindowState, setMainWindow } from './window/windowState';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from './storage/electronStorage';
import { registerStorageIpcHandlers } from './storage/electronStorageIpc';

// Stable AppUserModelId: required for Windows Action Center notifications,
// same in dev and prod (Phase 6a).
app.setAppUserModelId('com.tobil.soren');

// Single instance: the second launch focuses the first window.
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let store: SqliteStore | null = null;

app.on('second-instance', () => {
  mainWindow?.show();
  mainWindow?.focus();
});

app.whenReady().then(() => {
  // Single source of truth for app data dirs — set before any service reads a path.
  setElectronUserData(app.getPath('userData'));
  startCrashLogging();

  // 6c: real SQLite storage + typed IPC bridge (storage:get/set/remove/keys/clear).
  // A corrupt or unreadable database is reported before the window opens instead of
  // crashing the main process; recovery tooling lands with the backup feature (6g+).
  const databaseFile = resolveAppDataPath('storage/soren.db').resolved;
  try {
    store = SqliteStore.open(databaseFile);
    registerStorageIpcHandlers(createElectronStorage(store));
  } catch (error) {
    dialog.showErrorBox(
      'Soren could not open its database',
      `${(error as Error).message}\n\nDatabase: ${databaseFile}`,
    );
    app.quit();
    return;
  }

  const { x, y, width, height } = readWindowState();
  mainWindow = createWindow({ x, y, width, height });
  setMainWindow(mainWindow);
  saveWindowState(mainWindow);
});

app.on('will-quit', () => {
  store?.close();
  store = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
