// Phase 9c — main-process Flashcards IPC.
//
// The renderer asks main to show a picker, receives the reviewed dry-run report,
// and confirms with the report token. Main owns the copied source DB, the backup
// and the single import transaction.

import type { IpcMain } from 'electron';
import { registerIpcHandlers } from '@/main/ipc/ipcMainBridge';
import type { Permission } from '@/contract/permissions';
import {
  FLASHCARDS_IMPORT_CANCEL,
  FLASHCARDS_IMPORT_CONFIRM,
  FLASHCARDS_IMPORT_PICK,
  FLASHCARDS_LOAD,
  FLASHCARDS_SAVE,
  type FlashcardsImportReport,
  type FlashcardsImportResult,
} from '@/contract/flashcardsImport';
import { FlashcardsSnapshotSchema } from '@/services/flashcards/flashcards.types';
import type { FlashcardsTableStore } from './store';
import type { FlashcardsImportManager } from './importManager';

const ALL_FLASHCARDS_PERMISSIONS: readonly Permission[] = ['storage', 'fs.read'];

export interface FlashcardsIpcOptions {
  ipcMain?: IpcMain;
  /** Injected picker for tests and the packaged E2E hook. */
  pickFile?: () => Promise<string | null>;
}

function invalid(message: string, details?: string) {
  return {
    ok: false as const,
    error: { code: 'INVALID' as const, message, retryable: false, details },
  };
}

function failed(error: unknown, retryable = false) {
  return {
    ok: false as const,
    error: {
      code: 'UNKNOWN' as const,
      message: error instanceof Error ? error.message : String(error),
      retryable,
    },
  };
}

export function registerFlashcardsIpcHandlers(
  table: FlashcardsTableStore,
  importManager: FlashcardsImportManager,
  options: FlashcardsIpcOptions = {},
): void {
  const pickFile = options.pickFile ?? (async () => null);
  registerIpcHandlers(
    {
      [FLASHCARDS_LOAD]: async () => {
        try {
          const parsed = FlashcardsSnapshotSchema.safeParse(table.loadAll());
          if (!parsed.success) {
            return invalid('Stored flashcards data is invalid.', parsed.error.message);
          }
          return { ok: true as const, value: parsed.data };
        } catch (error) {
          return failed(error, true);
        }
      },
      [FLASHCARDS_SAVE]: async (rawInput) => {
        const input = rawInput as { snapshot: unknown };
        const parsed = FlashcardsSnapshotSchema.safeParse(input.snapshot);
        if (!parsed.success) {
          return invalid('Flashcards snapshot failed validation.', parsed.error.message);
        }
        try {
          table.saveAll(parsed.data);
          return { ok: true as const, value: undefined };
        } catch (error) {
          return failed(error, true);
        }
      },
      [FLASHCARDS_IMPORT_PICK]: async () => {
        try {
          const file = await pickFile();
          if (!file) return { ok: true as const, value: null };
          const report: FlashcardsImportReport = importManager.pick(file);
          return { ok: true as const, value: report };
        } catch (error) {
          return failed(error);
        }
      },
      [FLASHCARDS_IMPORT_CONFIRM]: async (rawInput) => {
        const input = rawInput as { token: string };
        try {
          const result: FlashcardsImportResult = importManager.confirm(input.token);
          return { ok: true as const, value: result };
        } catch (error) {
          return failed(error);
        }
      },
      [FLASHCARDS_IMPORT_CANCEL]: async (rawInput) => {
        const input = rawInput as { token: string };
        return { canceled: importManager.cancel(input.token) };
      },
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<Permission>(ALL_FLASHCARDS_PERMISSIONS) },
  );
}
