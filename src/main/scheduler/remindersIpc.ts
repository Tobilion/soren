// Scheduler IPC handlers (Phase 6e). Channel declarations live in the shared
// `src/contract/scheduler.ts` module.

import type { ReminderItem } from '@/services/reminders/reminders.types';
import {
  SCHEDULER_MISSED_CHANNEL,
  SCHEDULER_REMINDERS_CHANNEL,
  SCHEDULER_SAVE_CHANNEL,
} from '@/contract/scheduler';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';
import type { ReminderScheduler } from './reminderScheduler';
import type { RemindersTableStore } from './remindersTableStore';

/** Same input-type erasure pattern as `electronStorageIpc.handle`. */
function handle<I, O>(fn: (input: I) => Promise<O> | O): Parameters<typeof registerIpcHandlers>[0][string] {
  return (rawInput: unknown) => fn(rawInput as I);
}

export function registerSchedulerIpcHandlers(scheduler: ReminderScheduler, table?: RemindersTableStore): void {
  registerIpcHandlers(
    {
      [SCHEDULER_MISSED_CHANNEL]: async () => scheduler.getMissed(),
      [SCHEDULER_REMINDERS_CHANNEL]: async () => table?.listAll() ?? [],
      [SCHEDULER_SAVE_CHANNEL]: handle((input: { items: ReminderItem[] }) => {
        table?.saveAll(input.items);
        // The table changed: fire anything already due and re-arm the single timer.
        scheduler.tickNow();
        scheduler.reschedule();
        return { ok: true as const };
      }),
    },
    { appPermissions: new Set<'storage'>(['storage']) },
  );
}
