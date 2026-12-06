// Phase 10e — `code` detection and project opening.
//
// On Windows `where code` resolves the VS Code CLI shim; the real Code.exe is
// spawned directly so no shell is needed. Other platforms spawn `code` itself.

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface EditorProbe {
  available: boolean;
  commandPath: string | null;
}

export interface EditorDeps {
  where?: (command: string) => Promise<string[]>;
  exists?: (candidate: string) => boolean;
  launch?: (executable: string, args: string[]) => Promise<void>;
}

async function whereCommand(command: string): Promise<string[]> {
  const locator = process.platform === 'win32' ? 'where' : 'which';
  const result = await execFileAsync(locator, [command], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 3000,
    maxBuffer: 64 * 1024,
  });
  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function detectEditor(deps: EditorDeps = {}): Promise<EditorProbe> {
  try {
    const found = await (deps.where ?? whereCommand)('code');
    const commandPath =
      found.find((entry) => entry.toLowerCase().endsWith('.cmd')) ?? found[0] ?? null;
    return { available: Boolean(commandPath), commandPath };
  } catch {
    return { available: false, commandPath: null };
  }
}

function resolveWindowsExecutable(commandPath: string, exists: (candidate: string) => boolean): string {
  const lower = commandPath.toLowerCase();
  if (lower.endsWith('.exe')) return commandPath;
  const executable = path.resolve(path.dirname(commandPath), '..', 'Code.exe');
  return exists(executable) ? executable : commandPath;
}

export async function openEditor(
  root: string,
  deps: EditorDeps = {},
): Promise<{ ok: true } | { ok: false; message: string }> {
  const probe = await detectEditor(deps);
  if (!probe.available || !probe.commandPath) {
    return { ok: false, message: 'The `code` command was not found on PATH.' };
  }
  const exists = deps.exists ?? ((candidate: string) => fs.existsSync(candidate));
  const launch =
    deps.launch ??
    (async (executable: string, args: string[]) => {
      // Node refuses to spawn .cmd/.bat directly without a shell. Running the
      // shim through cmd.exe keeps shell quoting out of our own argument list.
      const needsCommandShell =
        process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(executable);
      const child = needsCommandShell
        ? spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', executable, ...args], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          })
        : spawn(executable, args, {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          });
      await new Promise<void>((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      child.unref();
    });

  const executable =
    process.platform === 'win32'
      ? resolveWindowsExecutable(probe.commandPath, exists)
      : probe.commandPath;
  try {
    await launch(executable, [root]);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
