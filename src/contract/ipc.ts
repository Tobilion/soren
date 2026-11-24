// Soren Stage B — typed IPC contract (Phase 6b).
//
// Every channel is declared once with a Zod input schema + required permissions;
// both directions of every message are validated (Zod), main registers handlers via
// `src/main/ipc/ipcMainBridge.ts`, and the preload exposes a typed `window.soren`
// API (see `src/preload/preload.ts`). Channels are added per-phase to `IPC_SCHEMAS`.

import { z } from 'zod';
import type { Permission } from './permissions';

export interface IpcChannelDef {
  /** Zod schema for the request payload. */
  schema: z.ZodTypeAny;
  /** Permissions the requesting App must declare for this channel (checked in 6b). */
  requiredPermissions: readonly Permission[];
  /** Optional human-readable purpose for docs (IPC.md). */
  purpose?: string;
}

export const IPC_SCHEMAS: Record<string, IpcChannelDef> = {};

/**
 * Declare an IPC channel. Channels are additive by design (a channel is removed only
 * with an explicit decision); passing `permissions` binds the channel to the App
 * permission set at registration time in `ipcMainBridge`.
 */
export interface DeclaredChannel {
  channel: string;
  schema: z.ZodTypeAny;
  requiredPermissions: readonly Permission[];
  purpose?: string;
}

export function declareChannel<T>(
  channel: string,
  schema: z.ZodType<T>,
  requiredPermissions: readonly Permission[] = [],
  purpose?: string,
): DeclaredChannel {
  if (IPC_SCHEMAS[channel]) {
    throw new Error(`IPC channel already declared: ${channel}`);
  }
  const def: IpcChannelDef = { schema, requiredPermissions, purpose };
  IPC_SCHEMAS[channel] = def;
  return { channel, ...def };
}

/** Validate a channel's input payload. Returns the parsed value; throws on invalid input. */
export function validateChannelInput<T>(channel: string, input: unknown): T {
  const def = IPC_SCHEMAS[channel];
  if (!def) throw new Error(`IPC channel not declared: ${channel}`);
  return def.schema.parse(input) as T;
}

/** Validate a channel's output payload. Returns the parsed value; throws on invalid output. */
export function validateChannelOutput<T>(channel: string, output: unknown): T {
  return validateChannelInput<T>(channel, output);
}

/** Typed main-process handler for a declared channel. */
export type SorenIpcHandler<TInput = unknown, TOutput = unknown> = (
  input: TInput,
  ctx: IpcHandlerContext,
) => Promise<TOutput> | TOutput;

export interface IpcHandlerContext {
  /** `app.getPath('userData')` — single source of truth (src/core/paths.ts). */
  userDataDir: string;
  /** Permissions of the App invoking the channel (from AppDefinition.manifest). */
  permissions: ReadonlySet<Permission>;
}

export type SorenIpcHandlers = Record<string, SorenIpcHandler>;

/** Permission helper: throws a DENIED-style error when an App lacks a required permission. */
export function assertChannelPermissions(
  channel: string,
  ctx: IpcHandlerContext,
  options: { onDenied?: (message: string) => void } = {},
): void {
  const def = IPC_SCHEMAS[channel];
  if (!def) throw new Error(`IPC channel not declared: ${channel}`);
  const missing = def.requiredPermissions.filter((p) => !ctx.permissions.has(p));
  if (missing.length > 0) {
    const message = `App missing required permission(s) ${missing.join(', ')} for channel '${channel}'`;
    options.onDenied?.(message);
    throw new Error(message);
  }
}

/**
 * Renderer-side typed API (`window.soren`). Implementations:
 *  - preload: `src/preload/preload.ts` (validates responses through IPC_SCHEMAS).
 *  - future: IPC stubs used in tests, e2e.
 */
export interface WindowSorenApi {
  /** Typed invoke — validates the response through the channel's Zod schema. */
  invoke<T = unknown>(channel: string, input: unknown): Promise<T>;
  /** Subscribe to a Main-side event stream. */
  on<T = unknown>(channel: string, cb: (payload: T) => void): () => void;
  /** Stable Electron version (set by main). */
  readonly electronVersion: string;
}
