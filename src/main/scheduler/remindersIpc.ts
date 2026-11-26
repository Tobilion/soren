// Scheduler IPC channels (Phase 6e).

import { z } from 'zod';
import { declareChannel } from '@/contract/ipc';
import { ReminderItemSchema, type ReminderItem } from '@/services/reminders/reminders.types';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';
import type { ReminderScheduler } from './reminderScheduler';
import type { RemindersTableStore } from './remindersTableStore';

/** Same input-type erasure pattern as `electronStorageIpc.handle`. */
function handle<I, O>(fn: (input: I) => Promise<O> | O): Parameters<typeof registerIpcHandlers>[0][string] {
  return (rawInput: unknown) => fn(rawInput as I);
}

export function registerSchedulerIpcHandlers(scheduler: ReminderScheduler, table?: RemindersTableStore): void {
  declareChannel(
    'scheduler:missed',
    z.object({}),
    {
      permissions: ['storage'],
      purpose: 'Get missed reminders (fired while the app was closed).',
      response: z.array(ReminderItemSchema),
    },
  );
  declareChannel(
    'scheduler:reminders',
    z.object({}),
    {
      permissions: ['storage'],
      purpose: 'Get all reminders from the main-process reminders table (single source of truth).',
      response: z.array(ReminderItemSchema),
    },
  );
  declareChannel(
    'scheduler:save',
    z.object({ items: z.array(ReminderItemSchema) }),
    {
      permissions: ['storage'],
      purpose: 'Save the reminders list (renderer -> main-process table).',
      response: z.object({ ok: z.literal(true) }),
    },
  );
  registerIpcHandlers(
    {
      'scheduler:missed': async () => scheduler.getMissed(),
      'scheduler:reminders': async () => table?.listAll() ?? [],
      'scheduler:save': handle((input: { items: ReminderItem[] }) => {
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
