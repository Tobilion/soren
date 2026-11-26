// Single-instance focus tests (Phase 6e, item 6).

import { describe, expect, it, vi } from 'vitest';
import { installSingleInstance, type SingleInstanceApp } from '../singleInstance';

function fakeApp(hasLock: boolean) {
  let listener: (() => void) | null = null;
  const app: SingleInstanceApp = {
    requestSingleInstanceLock: () => hasLock,
    on: (_event, cb) => {
      listener = cb;
    },
    quit: vi.fn(),
  };
  return { app, emitSecondInstance: () => listener?.(), quit: app.quit };
}

describe('single instance (Phase 6e item 6)', () => {
  it('second launch focuses the existing instance', () => {
    const { app, emitSecondInstance, quit } = fakeApp(true);
    const focus = vi.fn();
    expect(installSingleInstance(app, focus)).toBe(true);
    expect(quit).not.toHaveBeenCalled();
    emitSecondInstance();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('a second instance without the lock quits without installing a handler', () => {
    const { app, emitSecondInstance, quit } = fakeApp(false);
    const focus = vi.fn();
    expect(installSingleInstance(app, focus)).toBe(false);
    expect(quit).toHaveBeenCalledTimes(1);
    emitSecondInstance();
    expect(focus).not.toHaveBeenCalled();
  });
});
