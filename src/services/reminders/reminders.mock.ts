import { err, ok, type Result } from '@/contract';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import type {
  ReminderItem,
  RemindersService,
  RemindersSnapshot,
} from './reminders.types';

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
// The table is the single source of truth: all reads and writes go over IPC
// (`scheduler:reminders` / `scheduler:save`). The Stage A `reminders.v1` KV blob is
// no longer a live storage path; main imports it once at startup
// (see `src/main/scheduler/remindersTableStore.ts`).
export interface RemindersTableClient {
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

const NO_MAIN_PROCESS: Result<never> = err({
  code: 'UNKNOWN',
  message: 'Reminders are stored by the Soren desktop app.',
  details:
    'The browser preview has no main process. Run Soren through Electron (npm run electron) to read and write reminders.',
  retryable: true,
});

export class MockRemindersService implements RemindersService {
  private readonly tableClient: RemindersTableClient | null;

  constructor(tableClient: RemindersTableClient | null = getSorenTableClient()) {
    this.tableClient = tableClient;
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

    if (!this.tableClient) return NO_MAIN_PROCESS;
    const items = await this.tableClient.getReminders();
    return ok({ version: 1, reminders: items });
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
    if (!this.tableClient) return NO_MAIN_PROCESS;
    await this.tableClient.saveReminders(snapshot.reminders);
    return ok(undefined);
  }
}
