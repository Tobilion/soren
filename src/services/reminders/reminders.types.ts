import { z } from 'zod';
import type { Result } from '@/contract';

export const ReminderRepeatRuleSchema = z.union([
  z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly']),
  z.object({ everyMinutes: z.number().int().positive() }),
]);

export type ReminderRepeatRule = z.infer<typeof ReminderRepeatRuleSchema>;

export const ReminderActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('openApp'), appId: z.string().min(1) }),
  z.object({ type: z.literal('openTool'), toolId: z.string().min(1) }),
  z.object({ type: z.literal('runScene'), sceneId: z.string().min(1) }),
  z.object({
    type: z.literal('runCommand'),
    label: z.string().min(1),
    projectId: z.string().optional(),
    rawCommand: z.string().optional(),
  }),
]);

export type ReminderAction = z.infer<typeof ReminderActionSchema>;

export const ReminderPrioritySchema = z.enum(['low', 'medium', 'high']);
export type ReminderPriority = z.infer<typeof ReminderPrioritySchema>;

export const ReminderItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  dueAt: z.number().int().nonnegative(),
  repeat: ReminderRepeatRuleSchema.default('none'),
  priority: ReminderPrioritySchema.default('medium'),
  completedAt: z.number().int().nonnegative().nullable().default(null),
  snoozedUntil: z.number().int().nonnegative().nullable().default(null),
  firedAt: z.number().int().nonnegative().nullable().default(null),
  lastOccurrenceAt: z.number().int().nonnegative().nullable().default(null),
  missed: z.boolean().default(false),
  notifyBrowser: z.boolean().default(true),
  action: ReminderActionSchema.default({ type: 'none' }),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export type ReminderItem = z.infer<typeof ReminderItemSchema>;

export const RemindersSnapshotSchema = z.object({
  version: z.literal(1),
  reminders: z.array(ReminderItemSchema),
});

export type RemindersSnapshot = z.infer<typeof RemindersSnapshotSchema>;

export interface RemindersService {
  loadAll(): Promise<Result<RemindersSnapshot>>;
  saveAll(snapshot: RemindersSnapshot): Promise<Result<void>>;
}
