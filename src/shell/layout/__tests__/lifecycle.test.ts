import assert from 'node:assert/strict';
import { beforeEach, test, vi } from 'vitest';
import { clearAppRegistry, registerApp } from '@/core/registry';
import { DEFAULT_CANVAS } from '../layoutMath';
import { useLayoutStore } from '../layoutStore';

beforeEach(() => {
  vi.useFakeTimers();
  clearAppRegistry();
  useLayoutStore.setState({
    windows: [],
    focusedWindowId: null,
    activeWorkspaceId: 'main',
    canvas: DEFAULT_CANVAS,
  });
});

test('minimizeWindow calls onSuspend immediately and zero timer callbacks fire afterwards', () => {
  let ticks = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let suspendedCount = 0;

  registerApp({
    id: 'timer-app',
    manifest: {
      name: 'Timer App',
      icon: 'notes',
      version: '0.1.0',
      accentHue: 25,
      defaultSize: { w: 400, h: 300 },
      minSize: { w: 280, h: 200 },
      permissions: [],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {
        timer = setInterval(() => {
          ticks += 1;
        }, 50);
      },
      onSuspend: () => {
        suspendedCount += 1;
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      },
      onResume: () => {},
      onDispose: () => {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      },
    },
  });

  useLayoutStore.getState().openApp('timer-app');
  vi.advanceTimersByTime(160);
  assert.equal(ticks, 3);

  const winId = useLayoutStore.getState().windows[0]!.id;
  useLayoutStore.getState().minimizeWindow(winId);
  assert.equal(suspendedCount, 1);

  const ticksAtMinimize = ticks;
  vi.advanceTimersByTime(1000);
  assert.equal(ticks, ticksAtMinimize, 'Zero timer ticks may fire after minimize is requested');
  vi.useRealTimers();
});

test('minimizeAllActiveWorkspaceWindows suspends multiple apps immediately at action time', () => {
  let activeSubCallbacks = 0;
  let subAlive = false;

  registerApp({
    id: 'sub-app',
    manifest: {
      name: 'Sub App',
      icon: 'network',
      version: '0.1.0',
      accentHue: 90,
      defaultSize: { w: 400, h: 300 },
      minSize: { w: 280, h: 200 },
      permissions: [],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {
        subAlive = true;
      },
      onSuspend: () => {
        subAlive = false;
      },
      onResume: () => {
        subAlive = true;
      },
      onDispose: () => {
        subAlive = false;
      },
    },
  });

  const emitFakePush = () => {
    if (subAlive) activeSubCallbacks += 1;
  };

  useLayoutStore.getState().openApp('sub-app');
  emitFakePush();
  assert.equal(activeSubCallbacks, 1);

  useLayoutStore.getState().minimizeAllActiveWorkspaceWindows();
  emitFakePush();
  assert.equal(
    activeSubCallbacks,
    1,
    'Subscription must suspend synchronously when home.show minimizes all windows',
  );
  vi.useRealTimers();
});
