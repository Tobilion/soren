// Phase 8c/8g — Console registry, picker and run IPC handlers (main only).
//
// The native picker is the only path that adds a project. The renderer cannot
// supply a filesystem path directly except for the folder the user just chose.

import { dialog, type BrowserWindow } from 'electron';
import {
  CONSOLE_CANCEL,
  CONSOLE_CHECKPOINT,
  CONSOLE_PICK_FOLDER,
  CONSOLE_PREFLIGHT,
  CONSOLE_PROJECT_REGISTER,
  CONSOLE_PROJECT_REMOVE,
  CONSOLE_PROJECTS_LIST,
  CONSOLE_RUN,
  type ConsoleRunEventPayload,
} from '@/contract/consoleEngine';
import { classifyCommandRisk } from '@/core/safety';
import { createCheckpoint } from '@/engines/project-console/checkpoints';
import { preflightNpmCommand } from '@/engines/project-console/preflight';
import { createConsoleRunManager, type ConsoleRunManager } from '@/engines/project-console/runManager';
import type { ConsoleProjectStore } from '@/engines/project-console/projectRegistryStore';
import { registerIpcHandlers } from '../ipc/ipcMainBridge';

export interface ConsoleIpcOptions {
  registry: ConsoleProjectStore;
  send: (event: ConsoleRunEventPayload) => void;
  getWindow?: () => BrowserWindow | null;
  lifecycle?: { registerStoppable(target: { stop(): void }): () => void };
  ipcMain?: Parameters<typeof registerIpcHandlers>[1]['ipcMain'];
}

export interface ConsoleIpcHandle {
  runManager: ConsoleRunManager;
  stopAll: () => void;
}

export function registerConsoleIpcHandlers(options: ConsoleIpcOptions): ConsoleIpcHandle {
  const runManager = createConsoleRunManager({ send: options.send });

  registerIpcHandlers(
    {
      [CONSOLE_PICK_FOLDER]: async () => {
        // Packaged verification cannot click an OS dialog. The launch environment
        // is trusted (the renderer cannot set it), and the chosen path still goes
        // through the same canonicalization and registry validation.
        const automatedPick = process.env.SOREN_E2E_PICK_FOLDER;
        if (automatedPick) return { canceled: false, path: automatedPick };

        const win = options.getWindow?.() ?? null;
        const result = win
          ? await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Register project folder' })
          : await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Register project folder' });
        return {
          canceled: result.canceled,
          path: result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]!,
        };
      },
      [CONSOLE_PROJECTS_LIST]: () => ({ projects: options.registry.list() }),
      [CONSOLE_PROJECT_REGISTER]: (input) => {
        try {
          return { ok: true as const, project: options.registry.register((input as { path: string }).path) };
        } catch (error) {
          return {
            ok: false as const,
            message: error instanceof Error ? error.message : String(error),
          };
        }
      },
      [CONSOLE_PROJECT_REMOVE]: (input) => ({
        ok: options.registry.remove((input as { id: string }).id),
      }),
      [CONSOLE_PREFLIGHT]: (input) => {
        const value = input as { project: string; command: string; cwd?: string };
        const project = options.registry.find(value.project);
        if (!project) {
          return {
            ok: false as const,
            code: 'PROJECT_NOT_FOUND' as const,
            message: 'Project is not registered.',
            subfolders: [],
          };
        }
        return preflightNpmCommand(project.path, value.command, value.cwd);
      },
      [CONSOLE_CHECKPOINT]: (input) => {
        const project = options.registry.find((input as { project: string }).project);
        if (!project) return { ok: false as const, message: 'Project is not registered.' };
        const decision = {
          level: 'high' as const,
          reason: 'Manual checkpoint requested.',
          requiresCheckpoint: true,
          matchedRule: 'manual-checkpoint',
        };
        const result = createCheckpoint(project.path, decision);
        if (!result.created || !result.tag) {
          return { ok: false as const, message: result.reason ?? 'Checkpoint was not created.' };
        }
        const createdAt = Date.now();
        return {
          ok: true as const,
          checkpoint: {
            id: result.tag,
            project: project.id,
            createdAt,
            label: 'local checkpoint',
          },
        };
      },
      [CONSOLE_RUN]: (input) => {
        const value = input as {
          project: string;
          command: string;
          cwd?: string;
          timeoutMs?: number;
        };
        const project = options.registry.find(value.project);
        if (!project) return { ok: false as const, message: 'Project is not registered.' };
        // Re-check npm's package.json requirement in main so a renderer bug
        // cannot bypass the preflight; the check never executes the command.
        const preflight = preflightNpmCommand(project.path, value.command, value.cwd);
        if (!preflight.ok) return { ok: false as const, message: preflight.message };
        // High-risk commands require a verified local checkpoint first. Non-git
        // folders and dirty trees are refused rather than run without a restore point.
        const decision = classifyCommandRisk(value.command);
        if (decision.level === 'blocked') {
          return { ok: false as const, message: `Blocked command: ${decision.reason}` };
        }
        if (decision.requiresCheckpoint) {
          const checkpoint = createCheckpoint(project.path, decision);
          if (!checkpoint.created) {
            return {
              ok: false as const,
              message: `Checkpoint required before this command: ${checkpoint.reason ?? 'not created'}`,
            };
          }
        }
        const started = runManager.start(preflight.cwd, value.command, {
          timeoutMs: value.timeoutMs,
        });
        if (!started.ok) return { ok: false as const, message: started.message };
        return { ok: true as const, runId: started.runId };
      },
      [CONSOLE_CANCEL]: (input) => ({
        canceled: runManager.cancel((input as { runId: string }).runId),
      }),
    },
    {
      ipcMain: options.ipcMain,
      appPermissions: new Set<'fs.read' | 'process.spawn'>(['fs.read', 'process.spawn']),
    },
  );

  // Quit/session-end must not leave a dev server (or its children) behind.
  options.lifecycle?.registerStoppable({ stop: () => runManager.stopAll() });

  return { runManager, stopAll: () => runManager.stopAll() };
}
