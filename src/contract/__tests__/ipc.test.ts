// Tests for the IPC contract (Phase 6b/6c): declaration, request/response
// validation, and the per-App permission assertion.

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assertChannelPermissions,
  declareChannel,
  IPC_SCHEMAS,
  validateChannelInput,
  validateChannelOutput,
  type IpcHandlerContext,
} from '@/contract/ipc';
import type { Permission } from '@/contract/permissions';

const echo = declareChannel('test:echo', z.object({ value: z.string() }));

const guarded = declareChannel(
  'test:guarded',
  z.object({ value: z.string() }),
  {
    response: z.object({ pong: z.string() }),
    permissions: ['storage'],
  },
);

function ctx(permissions: string[]): IpcHandlerContext {
  return {
    userDataDir: 'C:/test/userdata',
    permissions: new Set(permissions) as ReadonlySet<Permission>,
  };
}

describe('IPC contract (Phase 6b/6c)', () => {
  it('declares a channel and exposes its schemas', () => {
    expect(IPC_SCHEMAS[echo.channel].schema).toBeDefined();
    expect(IPC_SCHEMAS[guarded.channel].response).toBeDefined();
  });

  it('rejects undeclared channels', () => {
    expect(() => validateChannelInput('nope:none', {})).toThrow('not declared');
    expect(() => validateChannelOutput('nope:none', {})).toThrow('not declared');
  });

  it('rejects a duplicate declaration', () => {
    expect(() => declareChannel('test:echo', z.object({ value: z.string() }))).toThrow(
      'already declared',
    );
  });

  it('validates input and returns the parsed payload', () => {
    const parsed = validateChannelInput<{ value: string }>('test:echo', { value: 'hi' });
    expect(parsed.value).toBe('hi');
    expect(() => validateChannelInput('test:echo', { value: 5 })).toThrow('Invalid input');
  });

  it('validates output through the response schema when one is declared', () => {
    expect(validateChannelOutput('test:guarded', { pong: 'ok' })).toEqual({ pong: 'ok' });
    expect(() => validateChannelOutput('test:guarded', { value: 'not a pong' })).toThrow(
      'Invalid output',
    );
  });

  it('falls back to the request schema when no response schema is declared', () => {
    expect(validateChannelOutput('test:echo', { value: 'hi' })).toEqual({ value: 'hi' });
    expect(() => validateChannelOutput('test:echo', { value: 5 })).toThrow('Invalid output');
  });

  it('assertChannelPermissions denies when permissions are missing', () => {
    expect(() => assertChannelPermissions('test:guarded', ctx([]))).toThrow(
      'missing required permission',
    );
  });

  it('assertChannelPermissions allows when the App declares the permission', () => {
    expect(() => assertChannelPermissions('test:guarded', ctx(['storage']))).not.toThrow();
    expect(() => assertChannelPermissions('test:echo', ctx([]))).not.toThrow();
  });
});
