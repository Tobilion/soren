// Soren Stage B — typed IPC contract (Phase 6b, extended in 6c).
//
// Every channel is declared once with a Zod request schema, an optional response
// schema, and the permissions an App must hold to call it. Both directions are
// validated: main side in `src/main/ipc/ipcMainBridge.ts`, renderer side in
// `src/preload/preload.ts`. Channels are added per phase to `IPC_SCHEMAS`.

import { z } from 'zod';
import type { Permission } from './permissions';

export interface IpcChannelDef {
  /** Zod schema for the request payload. */
  schema: z.ZodTypeAny;
  /** Zod schema for the response payload. Defaults to `schema` when omitted. */
  response?: z.ZodTypeAny;
  /** Permissions the requesting App must declare for this channel. */
  requiredPermissions: readonly Permission[];
  /** Optional human-readable purpose for docs (IPC.md). */
  purpose?: string;
}

export const IPC_SCHEMAS: Record<string, IpcChannelDef> = {};

export interface DeclareChannelOptions {
  /** Response schema when it differs from the request schema (e.g. storage Result types). */
  response?: z.ZodTypeAny;
  /** Permissions the caller must hold; defaults to none. */
  permissions?: readonly Permission[];
  /** Human-readable purpose, used to generate docs/IPC.md. */
  purpose?: string;
}

export interface DeclaredChannel {
  channel: string;
  schema: z.ZodTypeAny;
  response?: z.ZodTypeAny;
  requiredPermissions: readonly Permission[];
  purpose?: string;
}

/**
 * Declare an IPC channel. Channels are additive by design (a channel is removed only
 * with an explicit decision); declaring the same channel twice is a programming error.
 */
export function declareChannel<T>(
  channel: string,
  schema: z.ZodType<T>,
  options: DeclareChannelOptions = {},
): DeclaredChannel {
  if (IPC_SCHEMAS[channel]) {
    throw new Error(`IPC channel already declared: ${channel}`);
  }
  const def: IpcChannelDef = {
    schema,
    response: options.response,
    requiredPermissions: options.permissions ?? [],
    purpose: options.purpose,
  };
  IPC_SCHEMAS[channel] = def;
  return { channel, ...def };
}

function getChannelDef(channel: string): IpcChannelDef {
  const def = IPC_SCHEMAS[channel];
  if (!def) throw new Error(`IPC channel not declared: ${channel}`);
  return def;
}

/** Validate a channel's request payload. Returns the parsed value; throws on invalid input. */
export function validateChannelInput<T>(channel: string, input: unknown): T {
  const parsed = getChannelDef(channel).schema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid input for IPC channel '${channel}': ${parsed.error.message}`);
  }
  return parsed.data as T;
}

/** Validate a channel's response payload. Returns the parsed value; throws on invalid output. */
export function validateChannelOutput<T>(channel: string, output: unknown): T {
  const def = getChannelDef(channel);
  const parsed = (def.response ?? def.schema).safeParse(output);
  if (!parsed.success) {
    throw new Error(`Invalid output for IPC channel '${channel}': ${parsed.error.message}`);
  }
  return parsed.data as T;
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
  const def = getChannelDef(channel);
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
  /** Typed invoke — validates the response through the channel's response schema. */
  invoke<T = unknown>(channel: string, input: unknown): Promise<T>;
  /** Subscribe to a Main-side event stream. */
  on<T = unknown>(channel: string, cb: (payload: T) => void): () => void;
  /** Stable Electron version (set by main). */
  readonly electronVersion: string;
}
