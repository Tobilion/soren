// Service supervisor tests (Phase 6g), including the 10-second slow-engine proof.

import { describe, expect, it, vi } from 'vitest';
import { createServiceSupervisor, type ServiceChild } from '../supervisor';

class FakeChild implements ServiceChild {
  killed = false;
  private handlers: Record<string, Array<(arg: never) => void>> = {};

  kill(): void {
    this.killed = true;
  }

  on(event: string, cb: (arg: never) => void): void {
    (this.handlers[event] ??= []).push(cb);
  }

  emit(event: string, arg?: unknown): void {
    for (const cb of this.handlers[event] ?? []) cb(arg as never);
  }
}

function harness() {
  const children: FakeChild[] = [];
  const statuses: Array<Array<{ id: string; state: string; detail?: string; retryable: boolean }>> = [];
  const supervisor = createServiceSupervisor({
    ids: ['console'],
    spawn: () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    onStatus: (s) => statuses.push(s),
  });
  return { supervisor, children, statuses };
}

describe('ServiceSupervisor (Phase 6g)', () => {
  it('starts engines without waiting: a 10-second engine stays "starting" until it reports ready', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.startAll();
      expect(children).toHaveLength(1);
      expect(supervisor.getStatus('console')?.state).toBe('starting');

      vi.advanceTimersByTime(9_999);
      expect(supervisor.getStatus('console')?.state).toBe('starting');

      // The slow engine boots after 10 seconds; the shell was never blocked.
      vi.advanceTimersByTime(1);
      children[0]!.emit('message', { type: 'ready', detail: 'booted in 10s' });
      expect(supervisor.getStatus('console')?.state).toBe('ready');
      expect(supervisor.getStatus('console')?.detail).toBe('booted in 10s');
      supervisor.stopAll();
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails after the 15s timeout with a retryable status and log tail', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.start('console');
      children[0]!.emit('message', { type: 'log', line: 'loading engine' });
      vi.advanceTimersByTime(15_000);

      const status = supervisor.getStatus('console');
      expect(status?.state).toBe('failed');
      expect(status?.retryable).toBe(true);
      expect(status?.detail).toContain('loading engine');
      expect(children[0]!.killed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('restarts a crashed child with capped exponential backoff', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.start('console');
      children[0]!.emit('exit', 1);
      expect(children).toHaveLength(1);
      vi.advanceTimersByTime(999);
      expect(children).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(children).toHaveLength(2);

      children[1]!.emit('exit', 1);
      vi.advanceTimersByTime(1_999);
      expect(children).toHaveLength(2);
      vi.advanceTimersByTime(1);
      expect(children).toHaveLength(3);
      supervisor.stopAll();
    } finally {
      vi.useRealTimers();
    }
  });

  it('retry resets the attempt counter after failure', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.start('console');
      children[0]!.emit('exit', 1);
      vi.advanceTimersByTime(1_000);
      children[1]!.emit('exit', 1);
      vi.advanceTimersByTime(2_000);
      expect(supervisor.getStatus('console')?.state).toBe('starting');

      supervisor.retry('console');
      expect(children).toHaveLength(4);
      expect(supervisor.getStatus('console')?.detail).toBeUndefined();
      supervisor.stopAll();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not time out a child that reports ready (Phase 7 audit fix)', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.start('console');
      children[0]!.emit('message', { type: 'ready' });
      vi.advanceTimersByTime(15_000);
      expect(supervisor.getStatus('console')?.state).toBe('ready');
      supervisor.stopAll();
    } finally {
      vi.useRealTimers();
    }
  });

  it('stopAll kills children and reports every service stopped', () => {
    vi.useFakeTimers();
    try {
      const { supervisor, children } = harness();
      supervisor.startAll();
      supervisor.stopAll();
      expect(children[0]!.killed).toBe(true);
      expect(supervisor.getStatus('console')?.state).toBe('stopped');
      vi.advanceTimersByTime(60_000);
      expect(children).toHaveLength(1); // no restart after stop
    } finally {
      vi.useRealTimers();
    }
  });
});
