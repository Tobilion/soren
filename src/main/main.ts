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

import { app, BrowserWindow } from 'electron';
import { setElectronUserData, resolveAppDataPath } from '@/core/paths';
import { startCrashLogging, logMainEvent } from './crash/crashLogging';
import { recoverDatabase, type RecoveryDecision } from './storage/recovery';
import { createWindow } from './window/createWindow';
import { readWindowState, saveWindowState, setMainWindow } from './window/windowState';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from './storage/electronStorage';
import { registerStorageIpcHandlers, registerStorageIntegrityHandlers, registerStageAIpcHandlers } from './storage/electronStorageIpc';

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

app.whenReady().then(async () => {
  // Single source of truth for app data dirs — set before any service reads a path.
  setElectronUserData(app.getPath('userData'));
  startCrashLogging();

  // 6c: real SQLite storage + typed IPC bridge (storage:get/set/remove/keys/clear).
  // A corrupt or unreadable database shows a recovery dialog first (corrupt files are
  // moved aside as `*.corrupt-<timestamp>`); full details in docs/STORAGE.md.
  const databaseFile = resolveAppDataPath('storage/soren.db').resolved;
  try {
    store = SqliteStore.open(databaseFile);
    const storage = createElectronStorage(store);
    registerStorageIpcHandlers(storage);
    registerStorageIntegrityHandlers(store);
    registerStageAIpcHandlers(storage);
    if (store.hadUncleanShutdown) {
      logMainEvent('Previous shutdown was unclean; full integrity_check ran on open.');
    }
  } catch {
    const decision: RecoveryDecision = await recoverDatabase(databaseFile);
    if (decision === 'restored') {
      store = SqliteStore.open(databaseFile);
    } else if (decision === 'fresh') {
      store = SqliteStore.open(databaseFile);
    } else {
      logMainEvent('Recovery canceled; shutting down.');
      app.quit();
      return;
    }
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
