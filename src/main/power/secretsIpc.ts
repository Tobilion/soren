// Phase 10b — main-process secret scanner IPC.
//
// The registry is the same persisted Console registry: a scan target must have
// been added by the native folder picker. Raw values never leave the engine.

import path from 'node:path';
import {
  SECRETS_ACCEPT,
  SECRETS_HOOK,
  SECRETS_RESET,
  SECRETS_SCAN,
  type SecretScanResponse,
} from '@/contract/powerSecrets';
import type { ConsoleProjectStore } from '@/engines/project-console/projectRegistryStore';
import { createSecretBaselineStore } from '@/engines/secret-scanner/baseline';
import { generatePrePushHook } from '@/engines/secret-scanner/hook';
import { scanProject } from '@/engines/secret-scanner/scan';
import { registerPowerToolIpc, type RegisterPowerToolIpcOptions } from './registerPowerToolIpc';

export interface SecretScannerDeps {
  registry: Pick<ConsoleProjectStore, 'find'>;
  /** Directory for accepted-findings baselines (userData/power/secrets). */
  baselineDir: string;
  logger?: { info(message: string): void };
}

export interface SecretScannerService {
  scan(projectId: string): Promise<SecretScanResponse>;
  accept(projectId: string, findingId: string): { ok: boolean; acceptedCount: number };
  reset(projectId: string): { ok: boolean; acceptedCount: number };
  hook(): { hook: string };
}

export function createSecretScannerService(deps: SecretScannerDeps): SecretScannerService {
  const baseline = createSecretBaselineStore(deps.baselineDir);

  const findProject = (projectId: string) => {
    const project = deps.registry.find(projectId);
    return project;
  };

  return {
    async scan(projectId) {
      const project = findProject(projectId);
      if (!project) return { ok: false, message: 'Project not found in the Console registry.' };
      try {
        const result = await scanProject({
          projectId: project.id,
          projectName: project.name,
          root: project.path,
          accepted: baseline.load(project.id),
        });
        deps.logger?.info(
          `Secret scan ${project.id}: ${result.findings.length} findings, ${result.filesScanned} files, ${result.filesSkipped} skipped.`,
        );
        return { ok: true, scan: result };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        deps.logger?.info(`Secret scan ${project.id} failed: ${message}`);
        return { ok: false, message };
      }
    },
    accept(projectId, findingId) {
      if (!findProject(projectId)) return { ok: false, acceptedCount: 0 };
      try {
        return { ok: true, acceptedCount: baseline.accept(projectId, findingId) };
      } catch {
        return { ok: false, acceptedCount: 0 };
      }
    },
    reset(projectId) {
      if (!findProject(projectId)) return { ok: false, acceptedCount: 0 };
      try {
        return { ok: true, acceptedCount: baseline.reset(projectId) };
      } catch {
        return { ok: false, acceptedCount: 0 };
      }
    },
    hook() {
      return { hook: generatePrePushHook() };
    },
  };
}

export function registerSecretsIpcHandlers(
  deps: SecretScannerDeps & RegisterPowerToolIpcOptions,
): void {
  const service = createSecretScannerService(deps);
  registerPowerToolIpc(
    'secrets',
    {
      [SECRETS_SCAN]: async (input) => service.scan((input as { projectId: string }).projectId),
      [SECRETS_ACCEPT]: (input) => {
        const payload = input as { projectId: string; findingId: string };
        return service.accept(payload.projectId, payload.findingId);
      },
      [SECRETS_RESET]: (input) => service.reset((input as { projectId: string }).projectId),
      [SECRETS_HOOK]: () => service.hook(),
    },
    { ipcMain: deps.ipcMain },
  );
}

export function defaultBaselineDir(userDataDir: string): string {
  return path.join(userDataDir, 'power', 'secrets');
}
