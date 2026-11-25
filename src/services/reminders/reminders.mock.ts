import { err, ok, type Result, type StorageService } from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import {
  RemindersSnapshotSchema,
  type ReminderItem,
  type RemindersService,
  type RemindersSnapshot,
} from './reminders.types';

function atLocalHour(baseMs: number, dayOffset: number, hour: number, minute: number): number {
  const d = new Date(baseMs);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

export function createSeedRemindersSnapshot(now = Date.now()): RemindersSnapshot {
  const todayEvening = atLocalHour(now, 0, 19, 0);
  const todayLate = atLocalHour(now, 0, 21, 0);
  const todayAfternoon = Math.max(now + 45 * 60_000, atLocalHour(now, 0, 16, 0));
  const tomorrowMorning = atLocalHour(now, 1, 8, 30);
  const laterDate = atLocalHour(now, 3, 14, 0);

  const reminders: ReminderItem[] = [
    {
      id: 'rem-study-session',
      title: 'CSC 301 Evening Study Session',
      dueAt: todayAfternoon > todayEvening ? todayEvening + 86_400_000 : todayEvening,
      repeat: 'weekdays',
      priority: 'high',
      completedAt: null,
      snoozedUntil: null,
      firedAt: null,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: true,
      action: { type: 'runScene', sceneId: 'study-mode' },
      createdAt: now - 3_600_000,
      updatedAt: now - 3_600_000,
    },
    {
      id: 'rem-oja-project',
      title: 'Open project: Oja checkout polish',
      dueAt: todayAfternoon,
      repeat: 'none',
      priority: 'high',
      completedAt: null,
      snoozedUntil: null,
      firedAt: null,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: false,
      action: {
        type: 'runCommand',
        label: 'Open project: Oja',
        projectId: 'oja',
        rawCommand: 'dev server for oja',
      },
      createdAt: now - 2_400_000,
      updatedAt: now - 2_400_000,
    },
    {
      id: 'rem-mtn-bundle',
      title: 'Renew MTN 20GB campus data bundle',
      dueAt: todayLate,
      repeat: 'monthly',
      priority: 'medium',
      completedAt: null,
      snoozedUntil: null,
      firedAt: null,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: true,
      action: { type: 'openApp', appId: 'network' },
      createdAt: now - 1_800_000,
      updatedAt: now - 1_800_000,
    },
    {
      id: 'rem-eng204-lab',
      title: 'Submit ENG 204 Mechanics lab sheet',
      dueAt: tomorrowMorning,
      repeat: 'none',
      priority: 'medium',
      completedAt: null,
      snoozedUntil: null,
      firedAt: null,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: true,
      action: { type: 'openApp', appId: 'notes' },
      createdAt: now - 1_200_000,
      updatedAt: now - 1_200_000,
    },
    {
      id: 'rem-flashcards-deck',
      title: 'Review CSC 301 AVL flashcards deck',
      dueAt: laterDate,
      repeat: 'weekly',
      priority: 'low',
      completedAt: null,
      snoozedUntil: null,
      firedAt: null,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: false,
      action: { type: 'openApp', appId: 'flashcards' },
      createdAt: now - 900_000,
      updatedAt: now - 900_000,
    },
    {
      id: 'rem-done-sample',
      title: 'Push Dream Kick PWA sprite fix',
      dueAt: now - 7_200_000,
      repeat: 'none',
      priority: 'low',
      completedAt: now - 3_600_000,
      snoozedUntil: null,
      firedAt: now - 7_200_000,
      lastOccurrenceAt: null,
      missed: false,
      notifyBrowser: false,
      action: { type: 'none' },
      createdAt: now - 14_400_000,
      updatedAt: now - 3_600_000,
    },
  ];

  return { version: 1, reminders };
}

export const LEGACY_TOOL_ID_MAP: Record<string, string> = {
  'json-formatter': 'json-tool',
  'regex-tester': 'regex-tester',
  'color-contrast': 'color-picker',
  timer: 'timer',
};

export function migrateLegacyReminderSnapshot(snapshot: RemindersSnapshot): {
  snapshot: RemindersSnapshot;
  migrated: boolean;
} {
  let migrated = false;
  const reminders = snapshot.reminders.map((item) => {
    if (item.action.type === 'openTool') {
      const mapped = LEGACY_TOOL_ID_MAP[item.action.toolId];
      if (mapped && mapped !== item.action.toolId) {
        migrated = true;
        return { ...item, action: { type: 'openTool' as const, toolId: mapped } };
      }
    }
    return item;
  });
  return {
    snapshot: migrated ? { ...snapshot, reminders } : snapshot,
    migrated,
  };
}

// Renderer-facing adapter for the main-process reminders table (Phase 6e, item 2).
// When the Electron preload is present, all reads/writes go over IPC
// (`scheduler:reminders` / `scheduler:save`) — the table is the single source of
// truth. When absent (tests, Stage A), falls back to the StorageService `reminders.v1` blob.
interface RemindersTableClient {
  getReminders(): Promise<ReminderItem[]>;
  saveReminders(items: ReminderItem[]): Promise<unknown>;
}

function getSorenTableClient(): RemindersTableClient | null {
  if (typeof window === 'undefined' || !window.soren) return null;
  return {
    getReminders: () => window.soren.invoke('scheduler:reminders', {}),
    saveReminders: (items) => window.soren.invoke('scheduler:save', { items }),
  };
}

export class MockRemindersService implements RemindersService {
  private readonly tableClient: RemindersTableClient | null;

  constructor(private readonly getStorage: () => StorageService) {
    this.tableClient = getSorenTableClient();
  }

  async loadAll(): Promise<Result<RemindersSnapshot>> {
    const controls = getMockControls();
    if (controls.remindersFaultMode === 'loading') {
      for (let i = 0; i < 40; i += 1) {
        if (getMockControls().remindersFaultMode !== 'loading') break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    } else if (controls.slowStorageMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, controls.slowStorageMs));
    }

    const active = getMockControls().remindersFaultMode;
    if (active === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Reminders schedule failed to load (injected Mock error).',
        details:
          'MockRemindersService: faultMode=error. Switch Developer -> Reminders fault mode back to Normal and click Retry.',
        retryable: true,
      });
    }
    if (active === 'empty') {
      return ok({ version: 1, reminders: [] });
    }

    if (this.tableClient) {
      const items = await this.tableClient.getReminders();
      return ok({ version: 1, reminders: items });
    }
    return this.loadAllLegacy();
  }

  private async loadAllLegacy(): Promise<Result<RemindersSnapshot>> {
    const res = await this.getStorage().get<unknown>(STORAGE_KEYS.REMINDERS);
    if (!res.ok) {
      return err(res.error);
    }
    if (res.value === null) {
      return ok(createSeedRemindersSnapshot());
    }
    const parsed = RemindersSnapshotSchema.safeParse(res.value);
    if (!parsed.success) {
      return err({
        code: 'INVALID',
        message: 'Saved reminders payload was invalid.',
        retryable: true,
      });
    }
    const { snapshot, migrated } = migrateLegacyReminderSnapshot(parsed.data);
    if (migrated) {
      await this.getStorage().set(STORAGE_KEYS.REMINDERS, snapshot);
    }
    return ok(snapshot);
  }

  async saveAll(snapshot: RemindersSnapshot): Promise<Result<void>> {
    const controls = getMockControls();
    if (controls.remindersFaultMode === 'fail-save') {
      return err({
        code: 'DENIED',
        message: 'Unable to persist reminders (simulated save failure).',
        retryable: true,
      });
    }
    if (this.tableClient) {
      await this.tableClient.saveReminders(snapshot.reminders);
      return ok(undefined);
    }
    return this.getStorage().set(STORAGE_KEYS.REMINDERS, snapshot);
  }
}
