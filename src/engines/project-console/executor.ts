// Phase 8e — real console executor. IPC transport only; no listening ports.
// Dangerous commands are rejected by core/safety before any spawn happens.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { assertCommandExecutable } from '@/core/safety';

export const ALLOWED_EXECUTABLES = new Set([
  'node', 'npm', 'npx', 'git', 'python', 'python3', 'pytest', 'vitest', 'eslint', 'tsc',
]);
export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_OUTPUT_CAP = 1_000_000;

export interface ExecutorOptions {
  cwd: string;
  timeoutMs?: number;
  outputCap?: number;
  spawnFn?: (command: string, args: string[], options: Record<string, unknown>) => ChildProcess;
  killTree?: (pid: number) => void;
  env?: Readonly<Record<string, string>>;
}

export interface ExecutionHandle {
  cancel(): void;
  done: Promise<{ ok: boolean; exitCode: number | null; output: string; truncated: boolean; error?: string }>;
}

function killProcessTree(pid: number, killTree?: (pid: number) => void): void {
  if (killTree) {
    killTree(pid);
    return;
  }
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { shell: false, stdio: 'ignore' });
  }
}

/** Parses `command arg arg` into an argv array (no shell interpretation). */
export function toArgv(command: string): string[] {
  const matches = command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  return matches.map((token) => token.replace(/^["']|["']$/g, ''));
}

export function executePlan(rawCommand: string, options: ExecutorOptions): ExecutionHandle {
  assertCommandExecutable(rawCommand, { env: options.env });
  const [executable, ...args] = toArgv(rawCommand);
  if (!executable || !ALLOWED_EXECUTABLES.has(executable.toLowerCase())) {
    throw new Error(`Executable not allowed: ${executable ?? 'empty'}`);
  }

  const spawnFn = options.spawnFn ?? ((command: string, spawnArgs: string[], spawnOptions: Record<string, unknown>) =>
    spawn(command, spawnArgs, spawnOptions as Parameters<typeof spawn>[2]));
  const child = spawnFn(executable, args, {
    cwd: options.cwd,
    shell: false,
    windowsHide: true,
    env: {
      PATH: process.env.PATH ?? '',
      SystemRoot: process.env.SystemRoot ?? '',
      HOME: process.env.HOME ?? '',
      ...options.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  let truncated = false;
  let cancelled = false;
  const cap = options.outputCap ?? DEFAULT_OUTPUT_CAP;
  const collect = (chunk: Buffer | string): void => {
    const text = chunk.toString();
    if (output.length + text.length > cap) {
      output += text.slice(0, Math.max(0, cap - output.length));
      truncated = true;
    } else {
      output += text;
    }
  };
  child.stdout?.on('data', collect);
  child.stderr?.on('data', collect);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const done = new Promise<{ ok: boolean; exitCode: number | null; output: string; truncated: boolean; error?: string }>(
    (resolve) => {
      const finish = (exitCode: number | null, error?: string): void => {
        if (timer) clearTimeout(timer);
        resolve({ ok: !error && exitCode === 0, exitCode, output, truncated, error });
      };
      timer = setTimeout(() => {
        if (child.pid) killProcessTree(child.pid, options.killTree);
        finish(null, `timeout after ${options.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms`);
      }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      child.on('error', (error) => finish(null, error.message));
      child.on('close', (code) => finish(code, cancelled ? 'cancelled' : undefined));
    },
  );

  return {
    cancel() {
      cancelled = true;
      if (child.pid) killProcessTree(child.pid, options.killTree);
    },
    done,
  };
}
