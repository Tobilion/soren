// Phase 9c/9d — real FlashcardsService behind the existing UI interface.
//
// The renderer never touches SQLite or the filesystem: this class only speaks
// typed IPC to the main process, which owns the database and the import copy.

import { err, ok, type Result, type ServiceError } from '@/contract';
import {
  FLASHCARDS_IMPORT_CANCEL,
  FLASHCARDS_IMPORT_CONFIRM,
  FLASHCARDS_IMPORT_PICK,
  FLASHCARDS_LOAD,
  FLASHCARDS_SAVE,
  type FlashcardsImportReport,
  type FlashcardsImportResult,
} from '@/contract/flashcardsImport';
import type { FlashcardsService, FlashcardsSnapshot } from './flashcards.types';

export interface FlashcardsTransport {
  invoke<T>(channel: string, input: unknown): Promise<T>;
}

type IpcResult<T> = { ok: true; value: T } | { ok: false; error: ServiceError };

function unwrap<T>(result: IpcResult<T>): Result<T> {
  return result.ok ? ok(result.value) : err(result.error);
}

function failure(error: unknown, retryable: boolean): Result<never> {
  return err({
    code: 'UNKNOWN',
    message: error instanceof Error ? error.message : String(error),
    retryable,
  });
}

export class RealFlashcardsService implements FlashcardsService {
  constructor(private readonly transport: FlashcardsTransport) {}

  async loadAll(): Promise<Result<FlashcardsSnapshot>> {
    try {
      const result = await this.transport.invoke<IpcResult<FlashcardsSnapshot>>(FLASHCARDS_LOAD, {});
      return unwrap(result);
    } catch (error) {
      return failure(error, true);
    }
  }

  async saveAll(snapshot: FlashcardsSnapshot): Promise<Result<void>> {
    try {
      const result = await this.transport.invoke<IpcResult<void>>(FLASHCARDS_SAVE, { snapshot });
      return unwrap(result);
    } catch (error) {
      return failure(error, true);
    }
  }

  async pickStudyFlashImport(): Promise<Result<FlashcardsImportReport | null>> {
    try {
      const result = await this.transport.invoke<IpcResult<FlashcardsImportReport | null>>(
        FLASHCARDS_IMPORT_PICK,
        {},
      );
      return unwrap(result);
    } catch (error) {
      return failure(error, false);
    }
  }

  async confirmStudyFlashImport(token: string): Promise<Result<FlashcardsImportResult>> {
    try {
      const result = await this.transport.invoke<IpcResult<FlashcardsImportResult>>(
        FLASHCARDS_IMPORT_CONFIRM,
        { token },
      );
      return unwrap(result);
    } catch (error) {
      return failure(error, false);
    }
  }

  async cancelStudyFlashImport(token: string): Promise<Result<boolean>> {
    try {
      const response = await this.transport.invoke<{ canceled: boolean }>(
        FLASHCARDS_IMPORT_CANCEL,
        { token },
      );
      return ok(response.canceled);
    } catch (error) {
      return failure(error, false);
    }
  }
}
