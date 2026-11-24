import { z } from 'zod';

export const WindowModeSchema = z.enum([
  'normal',
  'compact',
  'fullscreen',
  'snapped-left',
  'snapped-right',
  'snapped-left-third',
  'snapped-center-third',
  'snapped-right-third',
]);

export type WindowMode = z.infer<typeof WindowModeSchema>;

export const WindowStateSchema = z.object({
  id: z.string().min(1),
  appId: z.string().min(1),
  toolId: z.string().min(1).optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().positive(),
  h: z.number().finite().positive(),
  z: z.number().int().nonnegative(),
  mode: WindowModeSchema,
  minimized: z.boolean(),
  workspaceId: z.string().min(1),
  restoreRect: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      w: z.number().finite().positive(),
      h: z.number().finite().positive(),
    })
    .optional(),
});

export type WindowState = z.infer<typeof WindowStateSchema>;

export const WorkspaceSnapshotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  windows: z.array(WindowStateSchema),
  focusedWindowId: z.string().nullable().default(null),
});

export type WorkspaceSnapshot = z.infer<typeof WorkspaceSnapshotSchema>;

export const WorkspacesStateSchema = z.object({
  version: z.literal(1),
  workspaces: z.array(WorkspaceSnapshotSchema).min(1),
});

export type WorkspacesState = z.infer<typeof WorkspacesStateSchema>;

export const LayoutConfigSchema = z.object({
  version: z.literal(1),
  activeWorkspaceId: z.string().min(1),
  windows: z.array(WindowStateSchema),
  focusedWindowId: z.string().nullable(),
});

export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;

export const SceneActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('openApp'), appId: z.string().min(1) }),
  z.object({ type: z.literal('openTool'), toolId: z.string().min(1) }),
  z.object({
    type: z.literal('setTheme'),
    themeId: z.enum(['cream', 'graphite', 'midnight']),
    accentId: z.enum(['ember', 'lime', 'violet', 'rose', 'teal', 'gold']).optional(),
  }),
  z.object({
    type: z.literal('startTimer'),
    label: z.string().min(1),
    minutes: z.number().positive(),
  }),
  z.object({ type: z.literal('runCommand'), commandId: z.string().min(1) }),
  z.object({ type: z.literal('wait'), seconds: z.number().min(0).max(30) }),
  z.object({
    type: z.literal('showToast'),
    title: z.string().min(1),
    description: z.string().optional(),
    tone: z.enum(['info', 'ok', 'warn', 'danger']).default('info'),
  }),
]);

export type SceneAction = z.infer<typeof SceneActionSchema>;

export const SceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string().min(1).default('sparkles'),
  description: z.string().optional(),
  actions: z.array(SceneActionSchema),
});

export type Scene = z.infer<typeof SceneSchema>;

export const NotificationItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  tone: z.enum(['info', 'ok', 'warn', 'danger']),
  createdAt: z.number().int().nonnegative(),
  read: z.boolean(),
  source: z.string().optional(),
  actionLabel: z.string().optional(),
  actionEvent: z.string().optional(),
});

export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationStoreStateSchema = z.object({
  version: z.literal(1),
  dnd: z.boolean(),
  items: z.array(NotificationItemSchema),
});

export type NotificationStoreState = z.infer<typeof NotificationStoreStateSchema>;
