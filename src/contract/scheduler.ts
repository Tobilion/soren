// Scheduler IPC channel declarations (Phase 6e). Shared by main and preload so
// the renderer can validate responses with the same Zod schemas.

import { z } from 'zod';
import { ReminderItemSchema } from '@/services/reminders/reminders.types';
import { declareChannel } from './ipc';

export const SCHEDULER_MISSED_CHANNEL = 'scheduler:missed';
export const SCHEDULER_REMINDERS_CHANNEL = 'scheduler:reminders';
export const SCHEDULER_SAVE_CHANNEL = 'scheduler:save';

declareChannel(SCHEDULER_MISSED_CHANNEL, z.object({}), {
  permissions: ['storage'],
  purpose: 'Get missed reminders (fired while the app was closed).',
  response: z.array(ReminderItemSchema),
});
declareChannel(SCHEDULER_REMINDERS_CHANNEL, z.object({}), {
  permissions: ['storage'],
  purpose: 'Get all reminders from the main-process reminders table (single source of truth).',
  response: z.array(ReminderItemSchema),
});
declareChannel(SCHEDULER_SAVE_CHANNEL, z.object({ items: z.array(ReminderItemSchema) }), {
  permissions: ['storage'],
  purpose: 'Save the reminders list (renderer -> main-process table).',
  response: z.object({ ok: z.literal(true) }),
});
