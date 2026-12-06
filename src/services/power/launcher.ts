// Phase 10e — renderer client for the project launcher.
//
// Git/editor actions go through the power-tool bridge. The dev server uses the
// existing Console run channels so the safety gates and quit cleanup apply.

import { err, ok, type Result } from '@/contract';
import { CONSOLE_CANCEL, CONSOLE_RUN, CONSOLE_RUN_EVENT, type ConsoleRunEventPayload } from '@/contract/consoleEngine';
import {
  LAUNCHER_EDITOR_STATUS,
  LAUNCHER_GIT_STATUS,
  LAUNCHER_OPEN_EDITOR,
  type GitStatus,
  type GitStatusResponse,
} from '@/contract/powerLauncher';
import { hasPowerBridge, powerInvoke } from './client';

const DEV_SERVER_TIMEOUT_MS = 12 * 60 * 60 * 1000;

export async function getProjectGitStatus(projectId: string): Promise<Result<GitStatus>> {
  const result = await powerInvoke<GitStatusResponse>(LAUNCHER_GIT_STATUS, { projectId });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(result.value.status);
}

export async function detectCodeEditor(): Promise<Result<boolean>> {
  const result = await powerInvoke<{ available: boolean }>(LAUNCHER_EDITOR_STATUS, {});
  if (!result.ok) return result;
  return ok(result.value.available);
}

export async function openProjectInEditor(projectId: string): Promise<Result<true>> {
  const result = await powerInvoke<{ ok: true } | { ok: false; message: string }>(
    LAUNCHER_OPEN_EDITOR,
    { projectId },
  );
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(true);
}

export async function startProjectDevServer(
  projectId: string,
  command: string,
): Promise<Result<string>> {
  const result = await powerInvoke<{ ok: true; runId: string } | { ok: false; message: string }>(
    CONSOLE_RUN,
    {
      planId: `launcher-${projectId}`,
      project: projectId,
      command,
      timeoutMs: DEV_SERVER_TIMEOUT_MS,
    },
  );
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'INVALID', message: result.value.message, retryable: false });
  }
  return ok(result.value.runId);
}

export async function stopProjectDevServer(runId: string): Promise<void> {
  await powerInvoke(CONSOLE_CANCEL, { runId });
}

export function subscribeConsoleRunEvents(
  listener: (event: ConsoleRunEventPayload) => void,
): () => void {
  if (!hasPowerBridge()) return () => {};
  return window.soren.on<ConsoleRunEventPayload>(CONSOLE_RUN_EVENT, listener);
}
