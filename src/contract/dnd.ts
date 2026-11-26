// Do-not-disturb IPC channels (Phase 6e, item 5).
//
// DND is owned by the main process. The tray and the Settings UI read/write it
// over IPC; main broadcasts `dnd:changed` so both stay in sync.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const DND_GET_CHANNEL = 'dnd:get';
export const DND_SET_CHANNEL = 'dnd:set';
export const DND_CHANGED_CHANNEL = 'dnd:changed';

const DndStateSchema = z.object({ enabled: z.boolean() });

declareChannel(DND_GET_CHANNEL, z.object({}), {
  response: DndStateSchema,
  permissions: ['notifications'],
  purpose: 'Read the current Do-not-disturb state from main.',
});
declareChannel(DND_SET_CHANNEL, DndStateSchema, {
  response: DndStateSchema,
  permissions: ['notifications'],
  purpose: 'Set Do-not-disturb in main (tray and Settings UI).',
});
declareChannel(DND_CHANGED_CHANNEL, DndStateSchema, {
  permissions: ['notifications'],
  purpose: 'Main -> renderer: Do-not-disturb changed (broadcast to the UI).',
});

export type DndState = z.infer<typeof DndStateSchema>;
