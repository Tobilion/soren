import { z } from 'zod';
import type { Result } from '@/contract';

export const LinkedRefSchema = z.object({
  type: z.enum(['course', 'topic', 'project', 'note']),
  id: z.string().min(1),
});
export type FocusLinkedRef = z.infer<typeof LinkedRefSchema>;

export const FocusSessionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['free', 'pomodoro', 'study']).default('free'),
  linkedRef: LinkedRefSchema.optional(),
  startedAt: z.number(),
  endedAt: z.number(),
  pausedMs: z.number().min(0).default(0),
  plannedMs: z.number().min(0).optional(),
});
export type FocusSession = z.infer<typeof FocusSessionSchema>;

export const ActiveFocusSessionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['free', 'pomodoro', 'study']).default('free'),
  linkedRef: LinkedRefSchema.optional(),
  startedAt: z.number(),
  pausedMs: z.number().min(0).default(0),
  pausedAt: z.number().nullable().default(null),
  plannedMs: z.number().min(0).optional(),
  lastHeartbeatAt: z.number(),
});
export type ActiveFocusSession = z.infer<typeof ActiveFocusSessionSchema>;

export const FocusSettingsSchema = z.object({
  dndDuringFocus: z.boolean().default(true),
  dimOtherWindows: z.boolean().default(false),
  pomoWorkMin: z.number().int().min(1).max(120).default(25),
  pomoBreakMin: z.number().int().min(1).max(60).default(5),
  pomoLongBreakMin: z.number().int().min(1).max(90).default(15),
  pomoCyclesBeforeLong: z.number().int().min(1).max(8).default(4),
  pomoAutoStartNext: z.boolean().default(false),
});
export type FocusSettings = z.infer<typeof FocusSettingsSchema>;

export const FocusSnapshotSchema = z.object({
  version: z.literal(1),
  active: ActiveFocusSessionSchema.nullable(),
  sessions: z.array(FocusSessionSchema),
  recentLabels: z.array(z.string()).default([]),
  settings: FocusSettingsSchema,
});
export type FocusSnapshot = z.infer<typeof FocusSnapshotSchema>;

export interface FocusService {
  loadAll(): Promise<Result<FocusSnapshot>>;
  saveAll(snapshot: FocusSnapshot): Promise<Result<void>>;
}
