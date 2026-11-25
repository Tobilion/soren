// Crash/error logging for the Electron main process (Soren Stage B).
// Logs uncaughtException / unhandledRejection / process-gone events to a rotating
// log file in userData/logs. Renderer crashes surface via the dialog shown in
// `recovery.ts`; see `docs/DECISIONS.md` entry for 6a ("crash handlers with a
// recovery dialog, uncaughtException/unhandledRejection logging").

import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { resolveAppDataPath } from '@/core/paths';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 3;

function logDir(): string {
  return path.dirname(resolveAppDataPath('logs/main.log').resolved);
}

function logFile(): string {
  return resolveAppDataPath('logs/main.log').resolved;
}

function rotate(): void {
  try {
    const file = logFile();
    const stat = fs.existsSync(file) ? fs.statSync(file) : null;
    if (!stat || stat.size < MAX_BYTES) return;
    const stamps: string[] = [];
    for (let i = MAX_FILES - 1; i >= 1; i -= 1) {
      const prev = file.replace(/\.log$/, `.${i}.log`);
      const next = file.replace(/\.log$/, `.${i + 1}.log`);
      if (fs.existsSync(prev)) fs.renameSync(prev, next);
      stamps.push(next);
    }
    fs.renameSync(file, file.replace(/\.log$/, '.1.log'));
    void stamps;
  } catch {
    // Logging must never throw (a crashed logger would crash the app).
  }
}

function append(line: string): void {
  try {
    fs.mkdirSync(logDir(), { recursive: true });
    rotate();
    fs.appendFileSync(logFile(), `${line}\n`, { encoding: 'utf8' });
  } catch {
    // Same: never throw from logging.
  }
}

export function startCrashLogging(): void {
  append(`[main] start ${new Date().toISOString()} pid=${process.pid}`);
  process.on('uncaughtException', (err) => {
    append(`[main] uncaughtException ${new Date().toISOString()}: ${err?.stack ?? String(err)}`);
  });
  process.on('unhandledRejection', (reason) => {
    append(`[main] unhandledRejection ${new Date().toISOString()}: ${(reason as Error)?.stack ?? String(reason)}`);
  });
  app.on('render-process-gone', (_event, details) => {
    append(`[main] render-process-gone ${JSON.stringify(details)}`);
  });
  app.on('child-process-gone', (_event, details) => {
    append(`[main] child-process-gone ${JSON.stringify(details)}`);
  });
}

/** Append an informational line to the main-process crash log. Never throws. */
export function logMainEvent(line: string): void {
  append(`[main] ${line}`);
}
