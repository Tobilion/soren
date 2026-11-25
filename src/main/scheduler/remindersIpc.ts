// Scheduler IPC channels (Phase 6e).

import { z } from 'zod';
import { declareChannel } from '@/contract/ipc';
import { ReminderItemSchema } from '@/services/reminders/reminders.types';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';
import type { ReminderScheduler } from './reminderScheduler';

export function registerSchedulerIpcHandlers(scheduler: ReminderScheduler): void {
  declareChannel(
    'scheduler:missed',
    z.object({}),
    {
      permissions: ['storage'],
      purpose: 'Get missed reminders (fired while the app was closed).',
      response: z.array(ReminderItemSchema),
    },
  );
  registerIpcHandlers(
    {
      'scheduler:missed': async () => scheduler.getMissed(),
    },
    { appPermissions: new Set<'storage'>(['storage']) },
  );
}
