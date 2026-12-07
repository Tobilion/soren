// Phase 10d — main-process log watcher service and IPC.
//
// Only paths the user chose through the native picker are readable. Watch
// events carry parsed, sanitized lines and grouped repeats, never raw file
// bytes; logs record counts only.

import fs from 'node:fs/promises';
import path from 'node:path';
import { dialog } from 'electron';
import {
  LOGS_LIST_FOLDER,
  LOGS_OPEN,
  LOGS_PICK_FILE,
  LOGS_PICK_FOLDER,
  LOGS_WATCH_START,
  LOGS_WATCH_STOP,
  type LogEvent,
  type LogFile,
  type LogSnapshot,
} from '@/contract/powerLogs';
import {
  buildLogSnapshot,
  DEFAULT_TAIL_LINES,
} from '@/engines/log-watcher/tail';
import {
  createLogWatcher,
  type LogWatcher,
  type LogWatcherOptions,
} from '@/engines/log-watcher/watcher';
import { registerPowerToolIpc, type RegisterPowerToolIpcOptions } from './registerPowerToolIpc';

const LOG_EXTENSIONS = new Set(['.log', '.txt', '.out', '.json', '.ndjson']);
const MAX_FOLDER_FILES = 200;

export interface LogsServiceDeps {
  pick?: (kind: 'file' | 'folder') => Promise<{ canceled: boolean; filePaths: string[] }>;
  send?: (event: LogEvent) => void;
  now?: () => number;
  logger?: { info(message: string): void };
  watcherOptions?: Partial<
    Pick<LogWatcherOptions, 'pollMs' | 'debounceMs' | 'maxLines' | 'watchFactory'>
  >;
}

export interface LogsService {
  pickFile(): Promise<{ canceled: boolean; path: string | null; name: string | null }>;
  pickFolder(): Promise<{ canceled: boolean; path: string | null; name: string | null }>;
  listFolder(folder: string): Promise<{ ok: true; files: LogFile[] } | { ok: false; message: string }>;
  open(file: string, maxLines?: number): Promise<
    { ok: true; snapshot: LogSnapshot } | { ok: false; message: string }
  >;
  watchStart(file: string): Promise<{ ok: true; watchId: string } | { ok: false; message: string }>;
  watchStop(watchId: string): { ok: boolean };
  stopAll(): void;
}

function pathKey(value: string): string {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

export function createLogsService(deps: LogsServiceDeps = {}): LogsService {
  const now = deps.now ?? Date.now;
  const allowedFiles = new Set<string>();
  const allowedRoots = new Set<string>();
  const watches = new Map<string, LogWatcher>();
  let counter = 0;

  // The packaged verification run supplies fixed paths because it cannot drive a
  // native dialog. Normal launches never set these variables.
  const automatedFile = process.env.SOREN_E2E_PICK_LOG_FILE;
  const automatedFolder = process.env.SOREN_E2E_PICK_LOG_FOLDER;

  const pick =
    deps.pick ??
    (async (kind: 'file' | 'folder') => {
      const automated = kind === 'file' ? automatedFile : automatedFolder;
      if (automated) return { canceled: false, filePaths: [automated] };
      const options: Electron.OpenDialogOptions = {
        title: kind === 'file' ? 'Open log file' : 'Open log folder',
        properties: kind === 'file' ? ['openFile'] : ['openDirectory'],
        filters:
          kind === 'file'
            ? [
                { name: 'Log files', extensions: ['log', 'txt', 'out', 'json', 'ndjson'] },
                { name: 'All files', extensions: ['*'] },
              ]
            : undefined,
      };
      const result = await dialog.showOpenDialog(options);
      return { canceled: result.canceled, filePaths: result.filePaths };
    });

  const isAllowed = (file: string): boolean => {
    const key = pathKey(file);
    if (allowedFiles.has(key)) return true;
    for (const root of allowedRoots) {
      if (isInside(root, key)) return true;
    }
    return false;
  };

  const rememberFile = (file: string): void => {
    allowedFiles.add(pathKey(file));
  };

  const rememberFolder = (folder: string): void => {
    allowedRoots.add(pathKey(folder));
  };

  const pickPath = async (kind: 'file' | 'folder') => {
    const result = await pick(kind);
    const selected = result.canceled ? null : (result.filePaths[0] ?? null);
    if (!selected) return { canceled: true, path: null, name: null };
    if (kind === 'file') rememberFile(selected);
    else rememberFolder(selected);
    return { canceled: false, path: selected, name: path.basename(selected) };
  };

  return {
    pickFile: () => pickPath('file'),
    pickFolder: () => pickPath('folder'),

    async listFolder(folder) {
      if (!allowedRoots.has(pathKey(folder))) {
        return { ok: false, message: 'Choose this folder with the picker first.' };
      }
      try {
        const entries = await fs.readdir(folder, { withFileTypes: true });
        const files: LogFile[] = [];
        for (const entry of entries) {
          if (!entry.isFile()) continue;
          if (!LOG_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
          const filePath = path.join(folder, entry.name);
          try {
            const stat = await fs.stat(filePath);
            files.push({
              path: filePath,
              name: entry.name,
              size: stat.size,
              modifiedAt: Math.floor(stat.mtimeMs),
            });
          } catch {
            continue;
          }
        }
        files.sort((a, b) => b.modifiedAt - a.modifiedAt || a.name.localeCompare(b.name));
        return { ok: true, files: files.slice(0, MAX_FOLDER_FILES) };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    },

    async open(file, maxLines = DEFAULT_TAIL_LINES) {
      if (!isAllowed(file)) {
        return { ok: false, message: 'Choose this file with the picker first.' };
      }
      try {
        const snapshot = await buildLogSnapshot(file, maxLines, now);
        deps.logger?.info(
          `Log open ${snapshot.name}: ${snapshot.lines.length} lines, ${snapshot.size} bytes, ${snapshot.groups.length} groups.`,
        );
        return { ok: true, snapshot };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    },

    async watchStart(file) {
      if (!isAllowed(file)) {
        return { ok: false, message: 'Choose this file with the picker first.' };
      }
      counter += 1;
      const watchId = `logwatch-${now()}-${counter}`;
      const watcher = createLogWatcher({
        file,
        maxLines: deps.watcherOptions?.maxLines,
        pollMs: deps.watcherOptions?.pollMs,
        debounceMs: deps.watcherOptions?.debounceMs,
        watchFactory: deps.watcherOptions?.watchFactory,
        now,
        onAppend: (groups, addedLines) => {
          deps.send?.({ watchId, kind: 'append', groups, addedLines });
        },
        onReset: (reason, snapshot) => {
          deps.send?.({ watchId, kind: 'reset', reason, snapshot });
        },
        onError: (message) => {
          deps.send?.({ watchId, kind: 'error', message });
        },
      });
      try {
        await watcher.start();
      } catch (error) {
        watcher.stop();
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }
      watches.set(watchId, watcher);
      deps.logger?.info(`Log watch started ${watchId} for ${path.basename(file)}.`);
      return { ok: true, watchId };
    },

    watchStop(watchId) {
      const watcher = watches.get(watchId);
      if (!watcher) return { ok: false };
      watcher.stop();
      watches.delete(watchId);
      deps.logger?.info(`Log watch stopped ${watchId}.`);
      return { ok: true };
    },

    stopAll() {
      for (const watcher of watches.values()) watcher.stop();
      watches.clear();
    },
  };
}

export interface LogsIpcDeps extends RegisterPowerToolIpcOptions, LogsServiceDeps {
  lifecycle?: { registerStoppable(target: { stop(): void }): () => void };
  service?: LogsService;
}

export function registerLogsIpcHandlers(deps: LogsIpcDeps = {}): LogsService {
  const service = deps.service ?? createLogsService(deps);

  registerPowerToolIpc(
    'logs',
    {
      [LOGS_PICK_FILE]: () => service.pickFile(),
      [LOGS_PICK_FOLDER]: () => service.pickFolder(),
      [LOGS_LIST_FOLDER]: (input) =>
        service.listFolder((input as { folder: string }).folder),
      [LOGS_OPEN]: (input) => {
        const payload = input as { path: string; maxLines?: number };
        return service.open(payload.path, payload.maxLines);
      },
      [LOGS_WATCH_START]: (input) =>
        service.watchStart((input as { path: string }).path),
      [LOGS_WATCH_STOP]: (input) =>
        service.watchStop((input as { watchId: string }).watchId),
    },
    { ipcMain: deps.ipcMain },
  );

  deps.lifecycle?.registerStoppable({ stop: () => service.stopAll() });
  return service;
}
