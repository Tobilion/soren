// Phase 8c/8g — Console project registry and execution contracts.
// The renderer never touches the filesystem or child processes; every registry
// read/write and every command run crosses the typed IPC bridge into main.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const CONSOLE_PICK_FOLDER = 'console:pickFolder';
export const CONSOLE_PROJECTS_LIST = 'console:projects:list';
export const CONSOLE_PROJECT_REGISTER = 'console:projects:register';
export const CONSOLE_PROJECT_REMOVE = 'console:projects:remove';
export const CONSOLE_PREFLIGHT = 'console:preflight';
export const CONSOLE_CHECKPOINT = 'console:checkpoint';
export const CONSOLE_RUN = 'console:run';
export const CONSOLE_CANCEL = 'console:cancel';
export const CONSOLE_RUN_EVENT = 'console:runEvent';

export const ConsoleProjectScriptsSchema = z.object({
  dev: z.string().min(1),
  build: z.string().min(1),
  test: z.string().min(1),
  lint: z.string().min(1),
  install: z.string().min(1),
});

export const ConsoleProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().min(1),
  stack: z.string(),
  localPathHint: z.string(),
  devCommand: z.string().min(1),
  aliases: z.array(z.string()),
  scripts: ConsoleProjectScriptsSchema,
});
export type ConsoleProject = z.infer<typeof ConsoleProjectSchema>;

export const ConsoleRunEventSchema = z.object({
  runId: z.string().min(1),
  type: z.enum(['line', 'done', 'error']),
  stream: z.enum(['stdout', 'stderr']).optional(),
  text: z.string().optional(),
  exitCode: z.number().int().nullable().optional(),
  message: z.string().optional(),
});
export type ConsoleRunEventPayload = z.infer<typeof ConsoleRunEventSchema>;

export const ConsolePreflightResultSchema = z.union([
  z.object({
    ok: z.literal(true),
    cwd: z.string().min(1),
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(['NO_PACKAGE_JSON', 'OUTSIDE_PROJECT', 'PROJECT_NOT_FOUND']),
    message: z.string().min(1),
    subfolders: z.array(z.string().min(1)),
  }),
]);
export type ConsolePreflightResult = z.infer<typeof ConsolePreflightResultSchema>;

declareChannel(CONSOLE_PICK_FOLDER, z.object({}), {
  response: z.object({ canceled: z.boolean(), path: z.string().nullable() }),
  permissions: ['fs.read'],
  purpose: 'Pick a project folder through Electron main (no renderer OS access).',
});

declareChannel(CONSOLE_PROJECTS_LIST, z.object({}), {
  response: z.object({ projects: z.array(ConsoleProjectSchema) }),
  permissions: ['fs.read'],
  purpose: 'List the persisted Console project registry.',
});

declareChannel(CONSOLE_PROJECT_REGISTER, z.object({ path: z.string().min(1) }), {
  response: z.union([
    z.object({ ok: z.literal(true), project: ConsoleProjectSchema }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
  permissions: ['fs.read'],
  purpose: 'Register a folder chosen through the native picker.',
});

declareChannel(CONSOLE_PROJECT_REMOVE, z.object({ id: z.string().min(1) }), {
  response: z.object({ ok: z.boolean() }),
  permissions: ['fs.read'],
  purpose: 'Remove a project from the persisted Console registry.',
});

declareChannel(
  CONSOLE_PREFLIGHT,
  z.object({
    project: z.string().min(1),
    command: z.string().min(1),
    cwd: z.string().min(1).optional(),
  }),
  {
    response: ConsolePreflightResultSchema,
    permissions: ['fs.read'],
    purpose: 'Check npm package.json presence before a Console run; never executes anything.',
  },
);

declareChannel(CONSOLE_CHECKPOINT, z.object({ project: z.string().min(1) }), {
  response: z.union([
    z.object({
      ok: z.literal(true),
      checkpoint: z.object({
        id: z.string().min(1),
        project: z.string().min(1),
        createdAt: z.number().int().nonnegative(),
        label: z.string().min(1),
      }),
    }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
  permissions: ['fs.read'],
  purpose: 'Create a local git checkpoint in a registered project.',
});

declareChannel(
  CONSOLE_RUN,
  z.object({
    planId: z.string().min(1),
    project: z.string().min(1),
    command: z.string().min(1),
    cwd: z.string().min(1).optional(),
    /** Optional run budget; dev servers started by the launcher set a long one. */
    timeoutMs: z.number().int().min(1000).max(24 * 60 * 60 * 1000).optional(),
  }),
  {
    response: z.union([
      z.object({ ok: z.literal(true), runId: z.string().min(1) }),
      z.object({ ok: z.literal(false), message: z.string() }),
    ]),
    permissions: ['process.spawn'],
    purpose: 'Run a Console command inside a registered project (argv-only, no shell).',
  },
);

declareChannel(CONSOLE_CANCEL, z.object({ runId: z.string().min(1) }), {
  response: z.object({ canceled: z.boolean() }),
  permissions: ['process.spawn'],
  purpose: 'Stop a running Console command and its child process tree.',
});

declareChannel(CONSOLE_RUN_EVENT, ConsoleRunEventSchema, {
  purpose: 'Main -> renderer: streamed Console command output and completion.',
});
