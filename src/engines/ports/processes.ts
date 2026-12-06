// Phase 10c — port listing, process inspection and guarded kill.
//
// Nothing here requires admin rights. The kill path deliberately repeats the
// tasklist lookup immediately before taskkill so a recycled PID cannot be
// mistaken for the process the user confirmed.

import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  PortEntry,
  PortKillResponse,
  PortProcess,
} from '@/contract/powerPorts';
import {
  checkProtectedProcess,
  normalizeProcessName,
  parseNetstat,
  parseTasklistCsv,
} from './netstat';

const execFileAsync = promisify(execFile);

export interface PortsDeps {
  runNetstat(): Promise<string>;
  runTasklist(): Promise<string>;
  fetchPath(pid: number): Promise<string | null>;
  kill(pid: number): Promise<void>;
  now?: () => number;
}

export interface PortsService {
  list(): Promise<{ ports: PortEntry[]; capturedAt: number }>;
  inspect(pid: number): Promise<PortProcess | null>;
  kill(input: { pid: number; expectedName: string; expectedPath?: string | null }): Promise<PortKillResponse>;
}

export function createDefaultPortsDeps(): PortsDeps {
  return {
    async runNetstat() {
      if (process.platform !== 'win32') {
        throw new Error('The port manager currently supports Windows only.');
      }
      const result = await execFileAsync('netstat', ['-ano'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        maxBuffer: 10 * 1024 * 1024,
      });
      return result.stdout;
    },
    async runTasklist() {
      const result = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        maxBuffer: 5 * 1024 * 1024,
      });
      return result.stdout;
    },
    async fetchPath(pid) {
      if (process.platform !== 'win32') return null;
      try {
        const result = await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `(Get-Process -Id ${pid} -ErrorAction Stop).Path`,
          ],
          {
            encoding: 'utf8',
            windowsHide: true,
            timeout: 3000,
            maxBuffer: 64 * 1024,
          },
        );
        const value = result.stdout.trim();
        return value || null;
      } catch {
        return null;
      }
    },
    async kill(pid) {
      if (process.platform === 'win32') {
        await execFileAsync('taskkill', ['/PID', String(pid), '/F'], {
          windowsHide: true,
          timeout: 5000,
          maxBuffer: 64 * 1024,
        });
        return;
      }
      process.kill(pid, 'SIGTERM');
    },
  };
}

function comparePaths(left: string, right: string): boolean {
  return path.resolve(left).toLowerCase() === path.resolve(right).toLowerCase();
}

export function createPortsService(deps: PortsDeps = createDefaultPortsDeps()): PortsService {
  return {
    async list() {
      const [netstatOutput, tasklistOutput] = await Promise.all([
        deps.runNetstat(),
        deps.runTasklist(),
      ]);
      const names = parseTasklistCsv(tasklistOutput);
      const ports = parseNetstat(netstatOutput).map((entry) => ({
        ...entry,
        processName: names.get(entry.pid) ?? '',
      }));
      return { ports, capturedAt: (deps.now ?? Date.now)() };
    },

    async inspect(pid) {
      const names = parseTasklistCsv(await deps.runTasklist());
      const name = names.get(pid);
      if (!name) return null;
      const processPath = await deps.fetchPath(pid);
      const protection = checkProtectedProcess(name, pid);
      return {
        pid,
        name,
        path: processPath,
        protected: protection.protected,
        protectedReason: protection.reason,
      };
    },

    async kill(input) {
      const names = parseTasklistCsv(await deps.runTasklist());
      const currentName = names.get(input.pid);
      if (!currentName) {
        return {
          ok: false,
          code: 'NOT_FOUND',
          message: `Process ${input.pid} is no longer running.`,
        };
      }
      if (normalizeProcessName(currentName) !== normalizeProcessName(input.expectedName)) {
        return {
          ok: false,
          code: 'PID_REUSED',
          message: `PID ${input.pid} now belongs to ${currentName}; nothing was killed.`,
        };
      }
      const protection = checkProtectedProcess(currentName, input.pid);
      if (protection.protected) {
        return {
          ok: false,
          code: 'PROTECTED',
          message: protection.reason ?? 'This process is protected.',
        };
      }
      const currentPath = await deps.fetchPath(input.pid);
      if (input.expectedPath) {
        if (!currentPath || !comparePaths(input.expectedPath, currentPath)) {
          return {
            ok: false,
            code: 'PID_REUSED',
            message: `PID ${input.pid} no longer matches the confirmed executable path.`,
          };
        }
      }
      try {
        await deps.kill(input.pid);
        return { ok: true, pid: input.pid };
      } catch (error) {
        return {
          ok: false,
          code: 'FAILED',
          message: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };
}
