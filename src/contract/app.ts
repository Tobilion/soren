import type React from 'react';
import { z } from 'zod';
import { PermissionSchema, type Permission } from './permissions';
import type { Result } from './result';
import type { CommandRiskLevel, SearchDoc } from './services';

export const IconIdSchema = z.enum([
  'home',
  'notes',
  'reminders',
  'network',
  'console',
  'flashcards',
  'toolbox',
  'focus',
  'settings',
  'logs',
  'launcher',
  'ports',
  'secrets',
  'calculator',
  'ruler',
  'braces',
  'binary',
  'regex',
  'palette',
  'timer',
  'clock',
  'bell',
  'capture',
  'search',
  'folder',
  'terminal',
  'sparkles',
  'trash',
  'info',
]);

export type IconId = z.infer<typeof IconIdSchema>;

export const SizeSchema = z.object({
  w: z.number().int().positive(),
  h: z.number().int().positive(),
});

export type Size = z.infer<typeof SizeSchema>;

export const CommandSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  shortcut: z.string().optional(),
});

export interface Command {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  shortcut?: string;
  run: () => void | Promise<void>;
}

export interface SceneActionDef {
  id: string;
  label: string;
  description?: string;
  paramsSchema?: z.ZodType;
  execute: (params: Record<string, unknown>) => void | Promise<void>;
}

export interface ActionDef {
  id: string;
  label: string;
  description?: string;
  execute: (payload?: Record<string, unknown>) => void | Promise<void>;
}

export interface AnswerCardAction {
  id: string;
  label: string;
  kind?: 'primary' | 'secondary' | 'danger';
  run: () => void | Promise<void>;
}

export type AnswerCard =
  | {
      kind: 'text';
      id: string;
      title: string;
      body: string;
      badge?: string;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'list';
      id: string;
      title: string;
      subtitle?: string;
      items: Array<{ id: string; label: string; meta?: string; onSelect?: () => void }>;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'action';
      id: string;
      title: string;
      description: string;
      actionLabel: string;
      onAction: () => void | Promise<void>;
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'table';
      id: string;
      title: string;
      columns: string[];
      rows: string[][];
      copyText?: string;
      actions?: AnswerCardAction[];
    }
  | {
      kind: 'risk-confirm';
      id: string;
      commandText: string;
      planId: string;
      project: string;
      risk: CommandRiskLevel;
      reason: string;
      requiresProjectTyping?: boolean;
      onConfirm?: () => void | Promise<void>;
      copyText?: string;
      actions?: AnswerCardAction[];
    };

export interface SkillContext {
  openApp: (appId: string) => void;
  runScene: (sceneId: string) => Promise<void>;
  search: (query: string) => Promise<SearchDoc[]>;
  now: () => Date;
}

export interface AskSkill {
  id: string;
  title: string;
  description?: string;
  patterns: string[];
  examples?: string[];
  run: (input: string, ctx: SkillContext) => Promise<Result<AnswerCard>>;
}

export interface AppContext {
  appId: string;
  windowId: string;
}

export interface WindowProps {
  windowId: string;
  appId: string;
  isFocused: boolean;
  mode: string;
  onRequestClose: () => void;
}

export interface WidgetProps {
  windowId: string;
  appId: string;
  isFocused: boolean;
  onExpand: () => void;
}

export interface ToolProps {
  toolId: string;
  isPoppedOut: boolean;
}

export interface AppLifecycle {
  onActivate: (ctx: AppContext) => void;
  onSuspend: () => void;
  onResume: () => void;
  onDispose: () => void;
}

export const AppManifestSchema = z.object({
  name: z.string().min(1),
  icon: IconIdSchema,
  version: z.string().min(1),
  accentHue: z.number().min(0).max(360),
  minSize: SizeSchema,
  defaultSize: SizeSchema,
  permissions: z.array(PermissionSchema),
  identity: z.object({
    signatureWidget: z.string().optional(),
    headerStyle: z.enum(['plain', 'serif', 'tabs']),
    surface: z.enum(['default', 'paper', 'terminal']),
  }),
});

export interface AppManifest {
  name: string;
  icon: IconId;
  version: string;
  accentHue: number;
  minSize: Size;
  defaultSize: Size;
  permissions: Permission[];
  identity: {
    signatureWidget?: string;
    headerStyle: 'plain' | 'serif' | 'tabs';
    surface: 'default' | 'paper' | 'terminal';
  };
}

export interface AppDefinition {
  id: string;
  manifest: AppManifest;
  settingsSchema?: z.ZodType;
  commands?: Command[];
  sceneActions?: SceneActionDef[];
  reminderActions?: ActionDef[];
  skills?: AskSkill[];
  Window: React.ComponentType<WindowProps>;
  Widget?: React.ComponentType<WidgetProps>;
  lifecycle: AppLifecycle;
}

export const ToolManifestSchema = z.object({
  name: z.string().min(1),
  icon: IconIdSchema,
  keywords: z.array(z.string()),
  description: z.string().optional(),
  category: z.enum(['math', 'convert', 'dev', 'design', 'focus']).optional(),
  defaultSize: SizeSchema.optional(),
  minSize: SizeSchema.optional(),
  pinnable: z.boolean().optional(),
});

export interface ToolDefinition {
  id: string;
  manifest: z.infer<typeof ToolManifestSchema>;
  Tool: React.ComponentType<ToolProps>;
  commands?: Command[];
}
