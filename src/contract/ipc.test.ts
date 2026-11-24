// Tests for the IPC contract (Phase 6b): channel declaration, input/output
// validation, and the per-App permission assertion.

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assertChannelPermissions, declareChannel, IPC_SCHEMAS, validateChannelInput, validateChannelOutput, type IpcHandlerContext } from '@/contract/ipc';

const testChannel = declareChannel('test:ping', z.object({ value: z.string() }));

function ctx(permissions: string[]): IpcHandlerContext {
  return { userDataDir: 'C:/test/userdata', permissions: new Set(permissions) as IpcHandlerContext['permissions'] };
}

describe('IPC contract (Phase 6b)', () => {
  it('declares a channel and exposes its schema', () => {
    expect(IPC_SCHEMAS[testChannel.channel].schema).toBeDefined();
  });

  it('rejects undeclared channels', () => {
    expect(() => validateChannelInput('nope:none', {})).toThrow('not declared');
  });

  it('validates input and returns the parsed payload', () => {
    const parsed = validateChannelInput<{ value: string }>('test:ping', { value: 'hi' });
    expect(parsed.value).toBe('hi');
    expect(() => validateChannelInput('test:ping', { value: 5 })).toThrow();
  });

  it('validates output through the same schema', () => {
    expect(() => validateChannelOutput('test:ping', { value: 5 })).toThrow();
  });

  it('assertChannelPermissions denies when permissions are missing', () => {
    expect(() => assertChannelPermissions('test:ping', ctx([]))).toThrow('missing required permission');
  });

  it('assertChannelPermissions allows when the App declares the permission', () => {
    expect(() => assertChannelPermissions('test:ping', ctx(['storage']))).not.toThrow();
  });
});
