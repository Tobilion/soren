// Phase 8e — run manager streaming, cancellation and blocked-command handling.

import { describe, expect, it, vi } from 'vitest';
import { createConsoleRunManager } from '../runManager';

function fakeHandle() {
  return {
    cancel: vi.fn(),
    done: Promise.resolve({ ok: true, exitCode: 0, output: '', truncated: false }),
  };
}

describe('console run manager (Phase 8e)', () => {
  it('streams complete lines and a final done event', async () => {
    const events: Array<{ type: string; text?: string; exitCode?: number | null }> = [];
    const execute = vi.fn((_command: string, options: { onOutput: (text: string, stream: 'stdout' | 'stderr') => void }) => {
      options.onOutput('first\nsecond', 'stdout');
      options.onOutput('\nthird\n', 'stderr');
      return fakeHandle();
    });
    const manager = createConsoleRunManager({
      send: (event) => events.push(event),
      execute: execute as unknown as typeof import('../executor').executePlan,
    });
    const started = manager.start('/tmp/project', 'npm run dev');
    expect(started.ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(execute).toHaveBeenCalledWith(
      'npm run dev',
      expect.objectContaining({ cwd: '/tmp/project' }),
    );
    expect(events.filter((event) => event.type === 'line').map((event) => event.text)).toEqual([
      'first',
      '',
      'third',
      'second',
    ]);
    expect(events.at(-1)).toMatchObject({ type: 'done', exitCode: 0 });
    expect(manager.activeCount()).toBe(0);
  });

  it('returns a refusal when execution is rejected before spawn', () => {
    const manager = createConsoleRunManager({
      send: () => undefined,
      execute: (() => {
        throw new Error('Blocked command (delete-outside-root)');
      }) as unknown as typeof import('../executor').executePlan,
    });
    expect(manager.start('/tmp/project', 'rm -rf /')).toEqual({
      ok: false,
      message: 'Blocked command (delete-outside-root)',
    });
    expect(manager.activeCount()).toBe(0);
  });

  it('cancels an active run and stops all runs on quit', () => {
    let resolveDone!: (value: { ok: boolean; exitCode: number | null; output: string; truncated: boolean }) => void;
    const done = new Promise<{ ok: boolean; exitCode: number | null; output: string; truncated: boolean }>((resolve) => {
      resolveDone = resolve;
    });
    const cancel = vi.fn();
    const manager = createConsoleRunManager({
      send: () => undefined,
      execute: (() => ({ cancel, done })) as unknown as typeof import('../executor').executePlan,
    });
    const started = manager.start('/tmp/project', 'npm run dev');
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    expect(manager.cancel(started.runId)).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(manager.cancel('missing')).toBe(false);

    const second = manager.start('/tmp/project', 'npm run dev');
    expect(second.ok).toBe(true);
    manager.stopAll();
    expect(cancel).toHaveBeenCalledTimes(2);
    resolveDone({ ok: true, exitCode: 0, output: '', truncated: false });
  });
});
