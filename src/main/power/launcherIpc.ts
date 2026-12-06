// Phase 10e — main-process launcher IPC.
//
// Git metadata and editor opening are fixed operations on a project that was
// already added through the native picker. Dev servers are started by the
// renderer through the existing Console run channel, not a new executor.

import {
  LAUNCHER_EDITOR_STATUS,
  LAUNCHER_GIT_STATUS,
  LAUNCHER_OPEN_EDITOR,
  type GitStatusResponse,
} from '@/contract/powerLauncher';
import type { ConsoleProjectStore } from '@/engines/project-console/projectRegistryStore';
import { detectEditor, openEditor, type EditorDeps } from '@/engines/launcher/editor';
import { readGitStatus, type GitRunner } from '@/engines/launcher/gitStatus';
import { registerPowerToolIpc, type RegisterPowerToolIpcOptions } from './registerPowerToolIpc';

export interface LauncherIpcDeps extends RegisterPowerToolIpcOptions {
  registry: Pick<ConsoleProjectStore, 'find'>;
  runGit?: GitRunner;
  editor?: EditorDeps;
  now?: () => number;
  logger?: { info(message: string): void };
}

export function registerLauncherIpcHandlers(deps: LauncherIpcDeps): void {
  const findProject = (projectId: string) => deps.registry.find(projectId);

  registerPowerToolIpc(
    'launcher',
    {
      [LAUNCHER_GIT_STATUS]: async (input): Promise<GitStatusResponse> => {
        const project = findProject((input as { projectId: string }).projectId);
        if (!project) {
          return { ok: false, code: 'FAILED', message: 'Project is not registered.' };
        }
        const result = await readGitStatus(project.path, {
          run: deps.runGit,
          now: deps.now,
        });
        if (result.ok) {
          deps.logger?.info(
            `Launcher git ${project.id}: branch=${result.status.branch ?? 'detached'} dirty=${result.status.dirty} ahead=${result.status.ahead} behind=${result.status.behind}.`,
          );
        }
        return result;
      },
      [LAUNCHER_EDITOR_STATUS]: async () => {
        const probe = await detectEditor(deps.editor);
        return { available: probe.available };
      },
      [LAUNCHER_OPEN_EDITOR]: async (input) => {
        const project = findProject((input as { projectId: string }).projectId);
        if (!project) return { ok: false as const, message: 'Project is not registered.' };
        const result = await openEditor(project.path, deps.editor);
        if (result.ok) deps.logger?.info(`Launcher opened ${project.id} in the editor.`);
        return result;
      },
    },
    { ipcMain: deps.ipcMain },
  );
}
