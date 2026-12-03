// Phase 8h — signed exit codes must stay signed and explain themselves.

import { describe, expect, it } from 'vitest';
import { describeExitCode } from '../logic/exitCodes';

describe('Console exit code descriptions (Phase 8h)', () => {
  it('maps success and common failure codes to plain language', () => {
    expect(describeExitCode(0)).toMatchObject({ signed: '0', label: 'Success', tone: 'ok' });
    expect(describeExitCode(1)).toMatchObject({ signed: '1', label: 'Failed', tone: 'danger' });
    expect(describeExitCode(127)).toMatchObject({
      signed: '127',
      label: 'Command not found',
      tone: 'danger',
    });
    expect(describeExitCode(130)).toMatchObject({ signed: '130', label: 'Stopped', tone: 'warn' });
  });

  it('keeps the sign on Windows Node/libuv codes and names ENOENT', () => {
    const result = describeExitCode(-4058);
    expect(result.code).toBe(-4058);
    expect(result.signed).toBe('-4058');
    expect(result.label).toContain('ENOENT');
    expect(result.detail).toContain('does not exist');
    expect(result.tone).toBe('danger');
  });

  it('explains permission and unknown negative codes without hiding the sign', () => {
    expect(describeExitCode(-4092)).toMatchObject({
      signed: '-4092',
      label: 'Permission denied (EACCES)',
    });
    const unknown = describeExitCode(-9999);
    expect(unknown.signed).toBe('-9999');
    expect(unknown.label).toBe('System error');
    expect(unknown.detail).toContain('-9999');
  });

  it('handles a missing exit code without inventing one', () => {
    const result = describeExitCode(null);
    expect(result.code).toBeNull();
    expect(result.signed).toBeNull();
    expect(result.label).toBe('No exit code');
  });
});
