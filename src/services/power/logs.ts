// Phase 10d — renderer client for the log watcher.

import { err, ok, type Result } from '@/contract';
import {
  LOGS_EVENT,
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
import { hasPowerBridge, powerInvoke } from './client';

export interface PickedLogPath {
  canceled: boolean;
  path: string | null;
  name: string | null;
}

export async function pickLogFile(): Promise<Result<PickedLogPath>> {
  return powerInvoke<PickedLogPath>(LOGS_PICK_FILE, {});
}

export async function pickLogFolder(): Promise<Result<PickedLogPath>> {
  return powerInvoke<PickedLogPath>(LOGS_PICK_FOLDER, {});
}

export async function listLogFolder(folder: string): Promise<Result<LogFile[]>> {
  const result = await powerInvoke<
    { ok: true; files: LogFile[] } | { ok: false; message: string }
  >(LOGS_LIST_FOLDER, { folder });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(result.value.files);
}

export async function openLogFile(file: string): Promise<Result<LogSnapshot>> {
  const result = await powerInvoke<
    { ok: true; snapshot: LogSnapshot } | { ok: false; message: string }
  >(LOGS_OPEN, { path: file });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(result.value.snapshot);
}

export async function startLogWatch(file: string): Promise<Result<string>> {
  const result = await powerInvoke<
    { ok: true; watchId: string } | { ok: false; message: string }
  >(LOGS_WATCH_START, { path: file });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(result.value.watchId);
}

export async function stopLogWatch(watchId: string): Promise<void> {
  await powerInvoke(LOGS_WATCH_STOP, { watchId });
}

export function subscribeLogEvents(listener: (event: LogEvent) => void): () => void {
  if (!hasPowerBridge()) return () => {};
  return window.soren.on<LogEvent>(LOGS_EVENT, listener);
}
