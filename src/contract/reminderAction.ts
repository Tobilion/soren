// Main -> renderer reminder events (Phase 6e, item 3).
//
// The main scheduler fires native notifications. When the reminder has an action
// (open App/Tool, run Scene or saved command), main delivers it to the renderer
// over this channel. Actions are queued until the renderer reports ready, so a
// notification fired during startup or a reload is never lost.
//
// Declared in a shared module: both the main process and the preload bundle import
// it so `window.soren.on(...)` can validate the payload with the same Zod schema.

import { z } from 'zod';
import { ReminderItemSchema } from '@/services/reminders/reminders.types';
import { declareChannel } from './ipc';

export const REMINDER_ACTION_CHANNEL = 'reminder:action';
export const REMINDER_SNOOZED_CHANNEL = 'reminder:snoozed';

export const ReminderActionEventSchema = z.object({ item: ReminderItemSchema });
export type ReminderActionEvent = z.infer<typeof ReminderActionEventSchema>;

declareChannel(REMINDER_ACTION_CHANNEL, ReminderActionEventSchema, {
  purpose: 'Main -> renderer: run the action of a fired reminder (open App/Tool/Scene/command).',
});
declareChannel(REMINDER_SNOOZED_CHANNEL, ReminderActionEventSchema, {
  purpose: 'Main -> renderer: a fired reminder was snoozed from the native toast.',
});
