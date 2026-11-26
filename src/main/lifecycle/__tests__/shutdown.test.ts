// Lifecycle coordinator tests (Phase 6e, item 6).

import { describe, expect, it, vi } from 'vitest';
import { createLifecycleCoordinator } from '../shutdown';

describe('lifecycle coordinator (Phase 6e item 6)', () => {
  it('stops tracked children and stoppables, once', () => {
    const lifecycle = createLifecycleCoordinator();
    const child = { kill: vi.fn() };
    const first = { stop: vi.fn() };
    const second = { stop: vi.fn() };
    lifecycle.trackChild(child);
    lifecycle.registerStoppable(first);
    lifecycle.registerStoppable(second);

    lifecycle.shutdown();
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(second.stop).toHaveBeenCalledTimes(1);
    expect(lifecycle.childCount()).toBe(0);
    expect(lifecycle.isShutdown).toBe(true);

    lifecycle.shutdown();
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(first.stop).toHaveBeenCalledTimes(1);
  });

  it('stops dependents before their owners (reverse registration order)', () => {
    const lifecycle = createLifecycleCoordinator();
    const order: string[] = [];
    lifecycle.registerStoppable({ stop: () => order.push('store') });
    lifecycle.registerStoppable({ stop: () => order.push('scheduler') });
    lifecycle.shutdown();
    expect(order).toEqual(['scheduler', 'store']);
  });

  it('a tracked child can be unregistered before shutdown', () => {
    const lifecycle = createLifecycleCoordinator();
    const child = { kill: vi.fn() };
    const untrack = lifecycle.trackChild(child);
    untrack();
    lifecycle.shutdown();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it('a failing target does not abort the rest of teardown', () => {
    const lifecycle = createLifecycleCoordinator();
    const child = { kill: () => { throw new Error('already dead'); } };
    const target = { stop: vi.fn() };
    lifecycle.trackChild(child);
    lifecycle.registerStoppable(target);
    expect(() => lifecycle.shutdown()).not.toThrow();
    expect(target.stop).toHaveBeenCalledTimes(1);
  });
});
