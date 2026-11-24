import { err, ok, type Result, type StorageService } from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import {
  FocusSnapshotSchema,
  type FocusService,
  type FocusSettings,
  type FocusSnapshot,
} from './focus.types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createDefaultFocusSettings(): FocusSettings {
  return {
    dndDuringFocus: true,
    dimOtherWindows: false,
    pomoWorkMin: 25,
    pomoBreakMin: 5,
    pomoLongBreakMin: 15,
    pomoCyclesBeforeLong: 4,
    pomoAutoStartNext: false,
  };
}

export function createSeedFocusSnapshot(now = Date.now()): FocusSnapshot {
  const todayStart = new Date(now);
  todayStart.setHours(10, 0, 0, 0);
  const t0 = todayStart.getTime();

  return {
    version: 1,
    active: null,
    sessions: [
      {
        id: 'foc-seed-1',
        label: 'CSC 301 Trees & Graphs',
        kind: 'pomodoro',
        linkedRef: { type: 'course', id: 'node-csc301' },
        startedAt: t0 - DAY_MS,
        endedAt: t0 - DAY_MS + 45 * 60_000,
        pausedMs: 0,
        plannedMs: 45 * 60_000,
      },
      {
        id: 'foc-seed-2',
        label: 'System Design Notes',
        kind: 'free',
        startedAt: t0 - 2 * DAY_MS,
        endedAt: t0 - 2 * DAY_MS + 35 * 60_000,
        pausedMs: 0,
      },
      {
        id: 'foc-seed-3',
        label: 'OS Locks Review',
        kind: 'pomodoro',
        linkedRef: { type: 'topic', id: 'node-os' },
        startedAt: t0 - 4 * DAY_MS,
        endedAt: t0 - 4 * DAY_MS + 25 * 60_000,
        pausedMs: 0,
        plannedMs: 25 * 60_000,
      },
    ],
    recentLabels: ['CSC 301 Trees & Graphs', 'System Design Notes', 'OS Locks Review', 'Deep Work'],
    settings: createDefaultFocusSettings(),
  };
}

export class MockFocusService implements FocusService {
  constructor(private readonly getStorage: () => StorageService) {}

  async loadAll(): Promise<Result<FocusSnapshot>> {
    const controls = getMockControls();
    if (controls.focusFaultMode === 'loading') {
      await new Promise((r) => setTimeout(r, 4000));
    }
    if (controls.focusFaultMode === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Simulated focus storage failure',
        retryable: true,
      });
    }
    if (controls.focusFaultMode === 'empty') {
      return ok({
        version: 1,
        active: null,
        sessions: [],
        recentLabels: [],
        settings: createDefaultFocusSettings(),
      });
    }

    const res = await this.getStorage().get<unknown>(STORAGE_KEYS.FOCUS_SESSIONS);
    if (!res.ok) return err(res.error);
    if (res.value === null) {
      return ok(createSeedFocusSnapshot());
    }
    const parsed = FocusSnapshotSchema.safeParse(res.value);
    if (!parsed.success) {
      return ok(createSeedFocusSnapshot());
    }
    return ok(parsed.data);
  }

  async saveAll(snapshot: FocusSnapshot): Promise<Result<void>> {
    const controls = getMockControls();
    if (controls.focusFaultMode === 'fail-save') {
      return err({
        code: 'DENIED',
        message: 'Simulated focus save failure',
        retryable: true,
      });
    }
    return this.getStorage().set(STORAGE_KEYS.FOCUS_SESSIONS, snapshot);
  }
}
