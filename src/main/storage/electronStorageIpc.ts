// Soren — main-process registration of the StorageService IPC channels (Phase 6c).
//
// Every channel declares a request schema and a response schema (`Result<...>`), so
// both directions are validated by `registerIpcHandlers`. Permissions: callers must
// hold `storage`. Today the bridge applies one permission set per channel; per-App
// permission resolution from `AppDefinition.manifest` lands with the App registry (6g).

import { z } from 'zod';
import type { IpcMain } from 'electron';
import { declareChannel, type DeclaredChannel, type SorenIpcHandler } from '@/contract/ipc';
import type { Permission } from '@/contract/permissions';
import type { StorageService } from '@/contract/services';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';
import {
  exportStageA,
  dryRunStageA,
  importStageA,
  StageAExportSchema,
  type StageAExport,
} from './stageAImport';
import { stageADryRunSchema, stageAImportResultSchema } from '@/contract/stageA';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const jsonValue: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().refine(Number.isFinite, 'Number must be finite'),
    z.boolean(),
    z.null(),
    z.array(jsonValue),
    z.record(z.string(), jsonValue),
  ]),
);

const serviceError = z.object({
  code: z.enum(['TIMEOUT', 'DENIED', 'NOT_FOUND', 'INVALID', 'OFFLINE', 'UNKNOWN']),
  message: z.string(),
  retryable: z.boolean(),
  details: z.string().optional(),
});

function result<T extends z.ZodTypeAny>(value: T) {
  return z.union([
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), error: serviceError }),
  ]);
}

const keyRequest = z.object({ key: z.string().min(1) });
const prefixRequest = z.object({ prefix: z.string().optional() });

interface StorageChannels {
  get: DeclaredChannel;
  set: DeclaredChannel;
  remove: DeclaredChannel;
  keys: DeclaredChannel;
  clear: DeclaredChannel;
}

// Declared once at module load; calling registerStorageIpcHandlers twice must not
// re-declare channels (declareChannel rejects duplicates).
const STORAGE_CHANNELS: StorageChannels = {
  get: declareChannel('storage:get', keyRequest, {
    response: result(jsonValue),
    permissions: ['storage'],
    purpose: 'Read a value by key.',
  }),
  set: declareChannel(
    'storage:set',
    z.object({ key: z.string().min(1), value: jsonValue }),
    {
      response: result(z.void()),
      permissions: ['storage'],
      purpose: 'Write a JSON value by key.',
    },
  ),
  remove: declareChannel('storage:remove', keyRequest, {
    response: result(z.void()),
    permissions: ['storage'],
    purpose: 'Delete a key.',
  }),
  keys: declareChannel('storage:keys', prefixRequest, {
    response: result(z.array(z.string())),
    permissions: ['storage'],
    purpose: 'List keys, optionally limited to a literal prefix.',
  }),
  clear: declareChannel('storage:clear', prefixRequest, {
    response: result(z.void()),
    permissions: ['storage'],
    purpose: 'Delete all keys, optionally limited to a literal prefix.',
  }),
};

export interface StorageIpcOptions {
  /** Test seam: pass a fake IpcMain; production uses Electron's singleton. */
  ipcMain?: IpcMain;
}

/**
 * The bridge receives `unknown` input and validates it against the channel schema
 * before calling the handler; this helper restores the concrete type at the call site.
 */
function handle<I, O>(fn: (input: I) => Promise<O> | O): SorenIpcHandler {
  return (rawInput) => fn(rawInput as I);
}

export function registerStorageIpcHandlers(
  storage: StorageService,
  options: StorageIpcOptions = {},
): void {
  registerIpcHandlers(
    {
      [STORAGE_CHANNELS.get.channel]: handle((input: { key: string }) => storage.get(input.key)),
      [STORAGE_CHANNELS.set.channel]: handle((input: { key: string; value: JsonValue }) =>
        storage.set(input.key, input.value),
      ),
      [STORAGE_CHANNELS.remove.channel]: handle((input: { key: string }) =>
        storage.remove(input.key),
      ),
      [STORAGE_CHANNELS.keys.channel]: handle((input: { prefix?: string }) =>
        storage.keys(input.prefix),
      ),
      [STORAGE_CHANNELS.clear.channel]: handle((input: { prefix?: string }) =>
        storage.clear(input.prefix),
      ),
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<Permission>(['storage']) },
  );
}

const integrityResult = z.object({ result: z.string(), durationMs: z.number() });

/**
 * On-demand full `integrity_check` (Settings → Developers, future UI).
 * Open uses `quick_check` per launch; full checks run when the previous process
 * exited uncleanly and here.
 */
export function registerStorageIntegrityHandlers(
  store: SqliteStore,
  options: StorageIpcOptions = {},
): void {
  declareChannel('storage:integrity', z.object({}), {
    permissions: ['storage'],
    response: integrityResult,
    purpose: 'Run integrity_check on demand.',
  });
  registerIpcHandlers(
    {
      'storage:integrity': async () => {
        const startedAt = Date.now();
        const result = store.integrityCheck();
        return { result, durationMs: Date.now() - startedAt };
      },
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<Permission>(['storage']) },
  );
}

/**
 * Stage A (browser prototype) export/import channels (Phase 6d).
 * The export result is validated with `StageAExportSchema` (input and response).
 */
export function registerStageAIpcHandlers(
  storage: StorageService,
  options: StorageIpcOptions = {},
): void {
  const stageAInput = z.object({});
  declareChannel('storage:stageA:export', stageAInput, {
    permissions: ['storage'],
    response: StageAExportSchema,
    purpose: 'Export all `soren:*` keys as a Stage A JSON snapshot.',
  });
  declareChannel(
    'storage:stageA:dryrun',
    z.object({ data: StageAExportSchema }),
    {
      permissions: ['storage'],
      response: stageADryRunSchema,
      purpose: 'Dry-run a Stage A export (counts, duplicates, anomalies).',
    },
  );
  declareChannel(
    'storage:stageA:import',
    z.object({ data: StageAExportSchema }),
    {
      permissions: ['storage'],
      response: stageAImportResultSchema,
      purpose: 'Import a Stage A export (non-destructive, idempotent).',
    },
  );

  registerIpcHandlers(
    {
      'storage:stageA:export': async () => {
        const res = await exportStageA(storage);
        if (!res.ok) throw new Error(res.error.message);
        return res.value;
      },
      'storage:stageA:dryrun': handle(async (input: { data: StageAExport }) => dryRunStageA(input.data)),
      'storage:stageA:import': handle(async (input: { data: StageAExport }) => {
        const { dryRun, imported, anomalies } = await importStageA(storage, input.data);
        // Post-import verification: dry-run count must equal the number written.
        const missing: string[] = [];
        for (const entry of dryRun.entries) {
          const read = await storage.get(entry.key);
          if (!read.ok) missing.push(entry.key);
        }
        return { dryRun, imported, missing, anomalies };
      }),
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<Permission>(['storage']) },
  );
}
