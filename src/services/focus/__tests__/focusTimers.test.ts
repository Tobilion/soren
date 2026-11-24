import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearLinkableProviders,
  registerLinkableProvider,
  resolveLinkableEntity,
} from '@/core/study/linkableEntities';
import { resetServices, setServices } from '@/services';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import { MockStorageService } from '@/services/storage/storage.mock';
import { connectNotificationToastBridge, useNotificationStore } from '@/shell/Notifications/notificationStore';
import { pushToast, useToastStore } from '@/ui/primitives/Toast';
import { useFocusRuntime } from '../focusRuntime';
import {
  aggregateDailyFocusMinutes,
  evaluateActiveSessionRecovery,
  splitSessionByMidnight,
  toLocalDateKey,
} from '../focusMath';
import { useTimersRuntime } from '../timersRuntime';

describe('Phase 4C Focus, Timers, Midnight split, DND & Linkable seams', () => {
  beforeEach(() => {
    resetServices();
    clearLinkableProviders();
    useToastStore.getState().clearAll();
  });

  afterEach(() => {
    useMockControlsStore.getState().setClockOffsetMs(0);
    vi.useRealTimers();
  });

  it('splits cross-midnight sessions across both local calendar dates', () => {
    const start = new Date(2026, 2, 15, 23, 30, 0).getTime(); // 23:30 Mar 15
    const end = new Date(2026, 2, 16, 0, 45, 0).getTime(); // 00:45 Mar 16 (75m total, 15m paused => 60m active)
    const split = splitSessionByMidnight({ startedAt: start, endedAt: end, pausedMs: 15 * 60_000 });

    const k1 = toLocalDateKey(start);
    const k2 = toLocalDateKey(end);
    expect(Object.keys(split)).toEqual([k1, k2]);
    expect(Math.round(split[k1]! / 60_000)).toBe(24);
    expect(Math.round(split[k2]! / 60_000)).toBe(36);
  });

  it('aggregates 10,000 focus sessions cleanly under 100ms', () => {
    const t0 = new Date(2026, 2, 1, 9, 0, 0).getTime();
    const sessions = Array.from({ length: 10_000 }, (_, i) => ({
      startedAt: t0 + (i % 100) * 600_000,
      endedAt: t0 + (i % 100) * 600_000 + 25 * 60_000,
      pausedMs: 0,
    }));
    const start = performance.now();
    const map = aggregateDailyFocusMinutes(sessions);
    const elapsed = performance.now() - start;
    expect(Object.values(map).reduce((a, b) => a + b, 0)).toBeGreaterThan(200_000);
    expect(elapsed).toBeLessThan(100);
  });

  it('flags interrupted >12h or reload-expired session with keep N minutes or discard', () => {
    const startedAt = 1_750_000_000_000;
    const active = {
      id: 'foc-1',
      label: 'Overnight Study',
      kind: 'free' as const,
      startedAt,
      pausedMs: 0,
      pausedAt: null,
      lastHeartbeatAt: startedAt,
    };
    // 14 hours later -> capped to 720m (12h)
    const check = evaluateActiveSessionRecovery(active, startedAt + 14 * 60 * 60_000);
    expect(check.needsPrompt).toBe(true);
    expect(check.cappedMinutes).toBe(720);
  });

  it('minimized timer alarm fires after simulated clock jump with zero UI polling ticks', async () => {
    const storage = new MockStorageService();
    setServices({ storage });
    await useTimersRuntime.getState().hydrate();
    const created = useTimersRuntime.getState().createTimer('Egg Timer', 1);
    expect(created).not.toBeNull();
    useTimersRuntime.getState().startTimer(created!.id);

    useMockControlsStore.getState().setClockOffsetMs(65_000);
    const fired = useTimersRuntime.getState().evaluateAlarms();
    expect(fired.some((f) => f.id === created!.id && f.ringing)).toBe(true);
  });

  it('allows high-priority reminders and timer alarms through DND while suppressing normal toasts', () => {
    connectNotificationToastBridge();
    useNotificationStore.getState().setDnd(true);

    pushToast({ title: 'Low toast', tone: 'info', priority: 'normal' });
    expect(useToastStore.getState().toasts).toHaveLength(0);

    pushToast({ title: 'Urgent Reminder', tone: 'warn', priority: 'high' });
    pushToast({ title: 'Timer Alarm', tone: 'danger', priority: 'alarm' });
    expect(useToastStore.getState().toasts.map((t) => t.title)).toEqual([
      'Urgent Reminder',
      'Timer Alarm',
    ]);
  });

  it('resolves deleted linkable courses/notes to "(deleted)" without crashing Focus runtime', () => {
    let exists = true;
    registerLinkableProvider('test', () =>
      exists ? [{ type: 'course', id: 'csc-301', label: 'CSC 301' }] : [],
    );
    expect(resolveLinkableEntity({ type: 'course', id: 'csc-301' })).toEqual({
      label: 'CSC 301',
      deleted: false,
    });
    exists = false;
    expect(resolveLinkableEntity({ type: 'course', id: 'csc-301' })).toEqual({
      label: '(deleted)',
      deleted: true,
    });
    expect(useFocusRuntime.getState()).toBeDefined();
  });
});
