// Phase 7e — consent gating and fallback-engine tests. No real CLI is spawned.

import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { runEngine, type EngineOptions } from '../ooklaRunner';

function fakeChild(): ChildProcess & { stdout: EventEmitter } {
  const child = new EventEmitter() as ChildProcess & { stdout: EventEmitter };
  (child as unknown as { stdout: EventEmitter }).stdout = new EventEmitter();
  (child as unknown as { pid: number }).pid = 4242;
  return child;
}

describe('Speedtest engine consent gating (Phase 7e)', () => {
  it('never spawns the CLI without stored consent', async () => {
    const spawnFn = vi.fn();
    const result = await runEngine({
      consent: { granted: false, at: null },
      binaryPath: 'C:\\speedtest.exe',
      spawnFn: spawnFn as unknown as EngineOptions['spawnFn'],
      probeFn: async () => ({ pingMs: 17, lossPct: 0, via: 'icmp' }),
      fallbackFn: async () => ({ engine: 'cloudflare-fallback', downMbps: 40, upMbps: 10, latencyMs: 17 }),
      now: () => 1,
    });
    expect(spawnFn).not.toHaveBeenCalled();
    expect(result.ok && result.value.status).toBe('complete');
    expect(result.ok && result.value.errorMessage).toContain('consent not stored');
  });

  it('passes license/GDPR flags only when consent exists', async () => {
    const calls: Array<{ command: string; args: string[]; options: { shell: boolean } }> = [];
    const child = fakeChild();
    const result = runEngine({
      consent: { granted: true, at: 1 },
      binaryPath: 'C:\\speedtest.exe',
      spawnFn: (command, args, options) => {
        calls.push({ command, args, options });
        queueMicrotask(() => {
          child.stdout.emit('data', JSON.stringify({
            type: 'result', download: { bandwidth: 1_250_000 }, upload: { bandwidth: 500_000 },
            ping: { latency: 18, jitter: 2 },
          }));
          child.emit('close', 0);
        });
        return child;
      },
      now: () => 1,
    });

    const completed = await result;
    expect(completed.ok && completed.value.status).toBe('complete');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.args).toContain('--accept-license');
    expect(calls[0]!.args).toContain('--accept-gdpr');
    expect(calls[0]!.options.shell).toBe(false);
  });

  it('uses the NetPulse fallback when the CLI is not installed', async () => {
    const result = await runEngine({
      consent: { granted: true, at: 1 },
      binaryPath: null,
      probeFn: async () => ({ pingMs: 25, lossPct: 0, via: 'tcp' }),
      fallbackFn: async () => ({ engine: 'cloudflare-fallback', downMbps: 35, upMbps: 9, latencyMs: 25 }),
      now: () => 1,
    });
    expect(result.ok && result.value.errorMessage).toContain('Ookla CLI not installed');
    expect(result.ok && result.value.latencyMs).toBe(25);
  });
});
