// Phase 10e — project launcher contracts.
//
// Git metadata is read with a fixed `git` child process (no shell, no user
// arguments). The dev server is not a new execution path: the launcher calls
// the existing Console run channel, so preflight, risk gates, checkpoints and
// quit-time process-tree cleanup all still apply.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const LAUNCHER_GIT_STATUS = 'power:launcher:gitStatus';
export const LAUNCHER_EDITOR_STATUS = 'power:launcher:editorStatus';
export const LAUNCHER_OPEN_EDITOR = 'power:launcher:openEditor';

export const GitCommitSchema = z.object({
  shortHash: z.string().min(1),
  subject: z.string(),
  author: z.string(),
  relative: z.string(),
});
export type GitCommit = z.infer<typeof GitCommitSchema>;

export const GitStatusSchema = z.object({
  branch: z.string().nullable(),
  detached: z.boolean(),
  upstream: z.string().nullable(),
  ahead: z.number().int().nonnegative(),
  behind: z.number().int().nonnegative(),
  dirty: z.boolean(),
  staged: z.number().int().nonnegative(),
  unstaged: z.number().int().nonnegative(),
  untracked: z.number().int().nonnegative(),
  lastCommit: GitCommitSchema.nullable(),
  checkedAt: z.number().int().nonnegative(),
});
export type GitStatus = z.infer<typeof GitStatusSchema>;

export const GitStatusResponseSchema = z.union([
  z.object({ ok: z.literal(true), status: GitStatusSchema }),
  z.object({
    ok: z.literal(false),
    code: z.enum(['GIT_MISSING', 'NOT_A_REPO', 'FAILED']),
    message: z.string().min(1),
  }),
]);
export type GitStatusResponse = z.infer<typeof GitStatusResponseSchema>;

declareChannel(LAUNCHER_GIT_STATUS, z.object({ projectId: z.string().min(1) }), {
  response: GitStatusResponseSchema,
  permissions: ['fs.read'],
  purpose: 'Read branch, dirty state, ahead/behind and last commit with a fixed git command.',
});

declareChannel(LAUNCHER_EDITOR_STATUS, z.object({}), {
  response: z.object({ available: z.boolean() }),
  permissions: ['process.spawn'],
  purpose: 'Detect whether the `code` editor command is available.',
});

declareChannel(LAUNCHER_OPEN_EDITOR, z.object({ projectId: z.string().min(1) }), {
  response: z.union([
    z.object({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), message: z.string().min(1) }),
  ]),
  permissions: ['fs.read', 'process.spawn'],
  purpose: 'Open a registered project in VS Code after detecting the `code` command.',
});
