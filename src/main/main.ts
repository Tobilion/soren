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

import { app, BrowserWindow, dialog, Menu, powerMonitor, utilityProcess } from 'electron';
import path from 'node:path';
import { setElectronUserData, resolveAppDataPath } from '@/core/paths';
import { REMINDER_ACTION_CHANNEL } from '@/contract/reminderAction';
import { CONSOLE_RUN_EVENT } from '@/contract/consoleEngine';
import { DND_CHANGED_CHANNEL } from '@/contract/dnd';
import { REMINDER_SNOOZED_CHANNEL } from '@/contract/reminderAction';
import {
  SERVICES_WATCH_CHANNEL,
  SUPERVISED_SERVICE_IDS,
} from '@/contract/serviceStatus';
import { startCrashLogging, logMainEvent } from './crash/crashLogging';
import { createLifecycleCoordinator } from './lifecycle/shutdown';
import { createServiceSupervisor, type ServiceChild } from './services/supervisor';
import { createNetpulseStorage } from '@/engines/netpulse/storage';
import { createNetworkEngineHandlers, readConsent } from './network/networkIpc';
import { createConsoleProjectStore } from '@/engines/project-console/projectRegistryStore';
import { registerConsoleIpcHandlers } from './console/projectRegistry';
import { runEngine } from '@/engines/netpulse/ooklaRunner';
import {
  applyProbeTick,
  getLatestSample,
  handleResume,
  netpulseTickMessage,
  setLatestSample,
  setNetpulseChild,
  shouldPoll,
  startPolling,
  stopPolling,
} from './netpulse/runtime';
import { registerServiceIpcHandlers } from './services/supervisorIpc';
import { recoverDatabase, type RecoveryDecision } from './storage/recovery';
import { createDndController, registerDndIpcHandlers, type DndController } from './notifications/dnd';
import { createWindow } from './window/createWindow';
import { registerWindowChromeIpcHandlers } from './window/windowChromeIpc';
import { focusWindow } from './window/windowFocus';
import { installSingleInstance } from './window/singleInstance';
import { readWindowState, saveWindowState, setMainWindow } from './window/windowState';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from './storage/electronStorage';
import { registerStorageIntegrityHandlers, registerStorageIpcHandlers, registerStageAIpcHandlers } from './storage/electronStorageIpc';
import { createRemindersTableStore, importStageAReminders } from './scheduler/remindersTableStore';
import { startReminderScheduler, type ReminderScheduler } from './scheduler/reminderScheduler';
import { createReminderActionDelivery, type ReminderActionDelivery } from './scheduler/reminderDelivery';
import { snoozeReminderInTable } from './scheduler/reminderActions';
import { registerSchedulerIpcHandlers } from './scheduler/remindersIpc';
import { createTrayManager, type TrayManagerHandle } from './tray/trayManager';
import { createFlashcardsTableStore } from './flashcards/store';
import {
  createFlashcardsImportManager,
  type FlashcardsImportManager,
} from './flashcards/importManager';
import { registerFlashcardsIpcHandlers } from './flashcards/flashcardsIpc';
import { registerSecretsIpcHandlers } from './power/secretsIpc';
import { registerPortsIpcHandlers } from './power/portsIpc';
import { registerLogsIpcHandlers } from './power/logsIpc';
import { registerLauncherIpcHandlers } from './power/launcherIpc';
import { LOGS_EVENT } from '@/contract/powerLogs';

// Stable AppUserModelId: required for Windows Action Center notifications,
// same in dev and prod (Phase 6a).
app.setAppUserModelId('com.tobil.soren');

// Packaged verification launches with an isolated, throwaway userData folder so
// it never reads or overwrites a real profile. Main-only launch hook; the
// renderer cannot set it and it has no effect unless the environment variable
// is present. The caller creates the directory before launching Soren.
const e2eUserData = process.env.SOREN_E2E_USER_DATA;
if (e2eUserData) app.setPath('userData', path.resolve(e2eUserData));

// Single instance: the second launch focuses the first window.
const gotTheLock = installSingleInstance(app, () => {
  logMainEvent('Second instance requested focus');
  focusWindow(mainWindow);
});

let mainWindow: BrowserWindow | null = null;
let store: SqliteStore | null = null;
let remindersTable: ReturnType<typeof createRemindersTableStore> | null = null;
let reminderScheduler: ReminderScheduler | null = null;
let reminderDelivery: ReminderActionDelivery | null = null;
let dndController: DndController | null = null;
let trayManager: TrayManagerHandle | null = null;
let serviceSupervisor: ReturnType<typeof createServiceSupervisor> | null = null;
let netpulseStorage: ReturnType<typeof createNetpulseStorage> | null = null;
let networkEngine: ReturnType<typeof createNetworkEngineHandlers> | null = null;
let flashcardsImport: FlashcardsImportManager | null = null;
let isQuitting = false;
let firstRunExplained = false;

const lifecycle = createLifecycleCoordinator();

// One idempotent teardown target covers every quit path (tray Quit, window close,
// Windows session end). Tracked child processes are stopped first.
lifecycle.registerStoppable({
  stop: () => {
    stopPolling();
    setNetpulseChild(null);
    reminderDelivery?.setReady(false);
    reminderDelivery = null;
    flashcardsImport?.discardAll();
    flashcardsImport = null;
    trayManager?.destroy();
    trayManager = null;
    reminderScheduler?.stop();
    reminderScheduler = null;
    store?.close();
    store = null;
  },
});

/** Show and focus the main window (notification click, tray Open). */
function showMainWindow(): void {
  focusWindow(mainWindow);
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
  mainWindow.webContents.send(channel, payload);
}

app.on('second-instance', () => {
  focusWindow(mainWindow);
});

app.whenReady().then(async () => {
  // A second instance quits in installSingleInstance; do no startup work here.
  if (!gotTheLock) return;
  // No native File/Edit/View/Window menu. Text editing shortcuts still work in inputs.
  Menu.setApplicationMenu(null);
  const bootStartedAt = Date.now();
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

  // Item 5: main owns DND (tray and Settings UI read/write it over IPC).
  dndController = await createDndController(createElectronStorage(store));
  registerDndIpcHandlers(dndController);

  // Phase 8g: the persisted Console registry and every command run live in main.
  // The renderer only sees folder-picker results and streamed run events.
  const consoleRegistry = createConsoleProjectStore(
    resolveAppDataPath('console/projects.json').resolved,
  );
  registerConsoleIpcHandlers({
    registry: consoleRegistry,
    send: (event) => sendToRenderer(CONSOLE_RUN_EVENT, event),
    getWindow: () => mainWindow,
    lifecycle,
  });

  // Phase 10b: the secret scanner reads the same registry and writes only
  // fingerprint baselines under userData.
  registerSecretsIpcHandlers({
    registry: consoleRegistry,
    baselineDir: resolveAppDataPath('power/secrets').resolved,
  });

  // Phase 10c: port listing and guarded process termination.
  registerPortsIpcHandlers();

  // Phase 10d: log tailing and watching; the lifecycle stop clears every timer.
  registerLogsIpcHandlers({
    send: (event) => sendToRenderer(LOGS_EVENT, event),
    lifecycle,
    logger: { info: (message) => logMainEvent(message) },
  });

  // Phase 10e: read-only git metadata and editor opening for registered projects.
  registerLauncherIpcHandlers({
    registry: consoleRegistry,
    logger: { info: (message) => logMainEvent(message) },
  });

  // 7c: main persists outages/tests from the engine's tick stream; the engine
  // utility process persists individual samples to the same SQLite file.
  netpulseStorage = createNetpulseStorage(store);
  const activeStore = store;
  networkEngine = createNetworkEngineHandlers({
    store: activeStore,
    send: sendToRenderer,
    getLatestSample,
    runSpeedTest: async () => {
      // Explicit UI click only; no launch/background invocation is wired.
      const consent = await readConsent(createElectronStorage(activeStore));
      const result = await runEngine({
        consent,
        onProgress: (progress) => networkEngine?.publishProgress(progress),
      });
      if (result.ok) {
        const test = result.value;
        // Persist in main: the worker may be restarted or busy with probes, and
        // a speed test can outlive its 15s start watchdog window.
        netpulseStorage?.insertTest({
          timestampMs: test.timestamp,
          status: test.status === 'complete' ? 'ok' : 'partial',
          downloadMbps: test.downMbps,
          uploadMbps: test.upMbps,
          pingMs: test.latencyMs,
          detail: test.errorMessage ?? null,
          engine: test.errorMessage?.startsWith('Ookla') ? 'ookla' : 'netpulse-fallback',
        });
      } else {
        netpulseStorage?.insertTest({
          timestampMs: Date.now(),
          status: 'failed',
          detail: result.error.message,
          engine: 'speedtest',
        });
      }
      return result;
    },
  });

  // 6g: engines run in utility processes under the supervisor. They are STARTED
  // after the renderer's first paint (see did-finish-load below), never before.
  serviceSupervisor = createServiceSupervisor({
    ids: SUPERVISED_SERVICE_IDS,
    spawn: (id) => {
      // 7b: NetPulse runs the real utility-process engine; the other three
      // placeholders are still the generic boot-simulation worker.
      const script =
        id === 'netpulse'
          ? path.join(__dirname, 'netpulse-worker.cjs')
          : path.join(__dirname, 'service-worker.mjs');
      const child = utilityProcess.fork(script, [], {
        serviceName: `soren-${id}`,
        env: {
          ...process.env,
          SOREN_SERVICE_ID: id,
          SOREN_DB_FILE: resolveAppDataPath('storage/soren.db').resolved,
        },
      });
      if (id === 'netpulse') {
        setNetpulseChild(child as unknown as { postMessage(message: unknown): void });
        child.on('message', (message: unknown) => {
          const tick = netpulseTickMessage(message);
          if (!tick) return;
          const result = applyProbeTick(tick);
          logMainEvent(
            `NetPulse tick ${tick.timestampMs}: ${tick.targets.map((target) => `${target.target}=${target.ok ? 'ok' : 'fail'}`).join(', ')}`,
          );
          const first = tick.targets[0] as { pingMs?: number | null } | undefined;
          if (first) {
            const sample = {
              latencyMs: first.pingMs ?? 0,
              downMbps: 0,
              status: tick.targets.every((target) => target.ok) ? ('active' as const) : ('offline' as const),
              timestamp: tick.timestampMs,
            };
            setLatestSample(sample);
            networkEngine?.publishPulse(sample);
          }
          if (result.openedOutage) {
            const outage = result.openedOutage;
            netpulseStorage?.upsertOutage({
              startMs: outage.startMs,
              endMs: outage.endMs,
              durationMs: outage.durationMs,
              cause: outage.cause,
              targetsFailed: outage.targetsFailed,
            });
            logMainEvent(`NetPulse outage opened at ${outage.startMs}`);
          }
          if (result.closedOutage) {
            const outage = result.closedOutage;
            netpulseStorage?.upsertOutage({
              startMs: outage.startMs,
              endMs: outage.endMs,
              durationMs: outage.durationMs,
              cause: outage.cause,
              targetsFailed: outage.targetsFailed,
            });
            logMainEvent(`NetPulse outage closed at ${outage.endMs}`);
          }
        });
        child.on('exit', () => setNetpulseChild(null));
      }
      return child as unknown as ServiceChild;
    },
    onStatus: (statuses) => sendToRenderer(SERVICES_WATCH_CHANNEL, statuses),
  });
  registerServiceIpcHandlers(serviceSupervisor);
  lifecycle.registerStoppable({ stop: () => serviceSupervisor?.stopAll() });

  const { x, y, width, height } = readWindowState();
  mainWindow = createWindow({ x, y, width, height });
  setMainWindow(mainWindow);
  saveWindowState(mainWindow);
  registerWindowChromeIpcHandlers(() => mainWindow);

  // Phase 9c/9d: real Flashcards tables and the StudyFlash import manager. The
  // source database is only read to hash/copy it; the picker stays in main.
  const flashcardsStore = createFlashcardsTableStore(store);
  const importManager = createFlashcardsImportManager({
    table: flashcardsStore,
    store,
    databaseFile,
    tempRoot: path.join(app.getPath('temp'), 'soren-flashcards-import'),
  });
  flashcardsImport = importManager;
  const e2eStudyFlash = process.env.SOREN_E2E_STUDYFLASH;
  registerFlashcardsIpcHandlers(flashcardsStore, importManager, {
    pickFile: async () => {
      if (e2eStudyFlash) return path.resolve(e2eStudyFlash);
      const pickerOptions = {
        title: 'Choose a StudyFlash database',
        properties: ['openFile' as const],
        filters: [{ name: 'SQLite database', extensions: ['db', 'sqlite', 'sqlite3'] }],
      };
      const result = mainWindow
        ? await dialog.showOpenDialog(mainWindow, pickerOptions)
        : await dialog.showOpenDialog(pickerOptions);
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
  });

  // Close-to-tray: prevent the default close and keep Soren running via the tray.
  const win = mainWindow;
  win.on('close', (event) => {
    if (isQuitting) return;
    if (trayManager?.closeToTrayEnabled()) {
      event.preventDefault();
      win.hide();
      if (!firstRunExplained) {
        firstRunExplained = true;
        void dialog.showMessageBox({
          type: 'info',
          title: 'Soren is now in the tray',
          message: 'Soren runs in the background and can notify you while closed.',
          buttons: ['OK'],
        });
      }
    }
  });

  // 6e item 3: reminder actions are delivered to the renderer over IPC. While the
  // renderer is loading (startup or reload) actions queue and flush on did-finish-load.
  reminderDelivery = createReminderActionDelivery({
    send: (item) => {
      if (win.isDestroyed() || win.webContents.isDestroyed()) return;
      win.webContents.send(REMINDER_ACTION_CHANNEL, { item });
    },
  });
  const setRendererReady = (ready: boolean) => reminderDelivery?.setReady(ready);
  win.webContents.on('did-finish-load', () => {
    setRendererReady(true);
    sendToRenderer(SERVICES_WATCH_CHANNEL, serviceSupervisor?.getStatuses() ?? []);
    logMainEvent(
      `Renderer first paint ${Date.now() - bootStartedAt}ms after appReady; starting engines in background.`,
    );
    // Defer to the next tick so paint/input are never blocked by engine startup.
    setImmediate(() => {
      serviceSupervisor?.startAll();
      startPolling();
    });
  });
  win.webContents.on('did-start-loading', () => setRendererReady(false));
  win.webContents.on('render-process-gone', () => setRendererReady(false));
  win.on('closed', () => setRendererReady(false));
  if (!win.webContents.isLoading()) setRendererReady(true);

  // 7b: probes stop while the window is minimized/hidden or the OS is suspended,
  // and resume with a >60s gap guard after sleep.
  let suspended = false;
  const updatePolling = (): void => {
    const visible = !win.isDestroyed() && win.isVisible() && !win.isMinimized();
    if (shouldPoll(visible, suspended)) startPolling();
    else stopPolling();
  };
  win.on('minimize', () => updatePolling());
  win.on('restore', () => updatePolling());
  win.on('show', () => updatePolling());
  win.on('hide', () => updatePolling());
  powerMonitor.on('suspend', () => {
    suspended = true;
    updatePolling();
  });
  powerMonitor.on('resume', () => {
    suspended = false;
    handleResume(Date.now());
    updatePolling();
  });

  // DevTools only in dev builds (SOREN_DEV_URL set by scripts/electron-dev.mjs).
  const isDevBuild = Boolean(process.env.SOREN_DEV_URL);
  win.webContents.on('before-input-event', (event, input) => {
    const devToolsKey =
      input.key === 'F12' ||
      (input.control && input.shift && input.key.toLowerCase() === 'i');
    if (!devToolsKey) return;
    event.preventDefault();
    if (isDevBuild) win.webContents.toggleDevTools();
  });

  // Tray toggles and IPC writes both flow through this listener.
  dndController?.onChange((enabled) => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(DND_CHANGED_CHANNEL, { enabled });
    }
    trayManager?.refreshMenu();
  });

  // 6e: real scheduler (reminders table) + tray icon (menu: Open, Quick capture,
  // Do-not-disturb, Quit) + close-to-tray.
  remindersTable = createRemindersTableStore(store);
  reminderScheduler = startReminderScheduler(store, {
    table: remindersTable,
    onNotificationClick: (item) => {
      showMainWindow();
      reminderDelivery?.enqueue(item);
    },
    onNotificationSnooze: (item, minutes) => {
      if (!remindersTable) return;
      const snoozed = snoozeReminderInTable(remindersTable, item.id, minutes, Date.now());
      if (!snoozed) return;
      logMainEvent(`Toast snooze: ${item.id} by ${minutes} min`);
      reminderScheduler?.reschedule();
      sendToRenderer(REMINDER_SNOOZED_CHANNEL, { item: snoozed });
    },
    onMissed: (items) => {
      logMainEvent(`Missed reminders on startup: ${items.map((i) => i.id).join(', ') || 'none'}`);
    },
    // DND suppresses the native notification and the action event (item 5).
    shouldNotify: () => !(dndController?.isEnabled() ?? false),
    onFire: (item) => reminderDelivery?.enqueue(item),
  });
  registerSchedulerIpcHandlers(reminderScheduler, remindersTable);
  // Item 2: import Stage A `reminders.v1` into the table (idempotent, dedupes by id).
  const stageAReminders = await importStageAReminders(createElectronStorage(store), remindersTable);
  if (stageAReminders.ok) logMainEvent('Imported Stage A reminders into the table.');

  trayManager = createTrayManager({
    onOpen: () => {
      focusWindow(mainWindow);
    },
    onQuickCapture: () => {
      mainWindow?.show();
    },
    onDoNotDisturb: () => {
      const controller = dndController;
      if (controller) void controller.setEnabled(!controller.isEnabled());
    },
    onQuit: () => app.quit(),
    closeToTrayEnabled: true,
    isDndEnabled: () => dndController?.isEnabled() ?? false,
  });
});

// Every quit path uses the same idempotent teardown. `isQuitting` keeps the
// close-to-tray handler from intercepting the window close during a real quit.
app.on('before-quit', () => {
  isQuitting = true;
  lifecycle.shutdown();
});

// Windows shutdown / logoff: stop children, scheduler, tray and storage before
// the OS tears the process down. Electron's bundled typings omit `session-end`,
// so the registration uses a narrow structural cast (the event is emitted on Windows).
app.on('session-end' as 'will-quit', () => {
  isQuitting = true;
  lifecycle.shutdown();
  app.quit();
});

app.on('will-quit', () => {
  lifecycle.shutdown();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
