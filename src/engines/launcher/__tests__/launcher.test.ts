// Phase 10e — project launcher engine and IPC tests.
//
// Git is always a fake runner here; no test invokes the real `git`. Editor
// probing uses injected `where`/`launch` functions, so no editor is opened.

import path from 'node:path';
import type { IpcMain } from 'electron';
import { describe, expect, it } from 'vitest';
import {
  LAUNCHER_EDITOR_STATUS,
  LAUNCHER_GIT_STATUS,
  LAUNCHER_OPEN_EDITOR,
  GitStatusResponseSchema,
} from '@/contract/powerLauncher';
import {
  parseGitBranchLine,
  parseGitStatus,
  readGitStatus,
  type GitRunner,
} from '../gitStatus';
import { detectEditor, openEditor } from '../editor';

const STATUS_WITH_UPSTREAM = [
  '## main...origin/main [ahead 1, behind 2]',
  ' M src/app.ts',
  'A  src/new.ts',
  '?? notes.txt',
].join('\n');

const LOG_SAMPLE = ['abc123full', 'abc123', 'Add launcher', 'Tobil', '2 hours ago'].join('\u0000');

describe('git status parsing', () => {
  it('parses branch, upstream and ahead/behind counts', () => {
    expect(parseGitBranchLine('## main...origin/main [ahead 1, behind 2]')).toEqual({
      branch: 'main',
      detached: false,
      upstream: 'origin/main',
      ahead: 1,
      behind: 2,
    });
    expect(parseGitBranchLine('## feature/login')).toEqual({
      branch: 'feature/login',
      detached: false,
      upstream: null,
      ahead: 0,
      behind: 0,
    });
    expect(parseGitBranchLine('## HEAD (no branch)')).toEqual({
      branch: null,
      detached: true,
      upstream: null,
      ahead: 0,
      behind: 0,
    });
    expect(parseGitBranchLine('## No commits yet on main')).toEqual({
      branch: 'main',
      detached: false,
      upstream: null,
      ahead: 0,
      behind: 0,
    });
  });

  it('counts staged, unstaged and untracked files and reads the last commit', () => {
    const status = parseGitStatus(STATUS_WITH_UPSTREAM, LOG_SAMPLE, 1234);
    expect(status).toEqual({
      branch: 'main',
      detached: false,
      upstream: 'origin/main',
      ahead: 1,
      behind: 2,
      dirty: true,
      staged: 1,
      unstaged: 1,
      untracked: 1,
      lastCommit: {
        shortHash: 'abc123',
        subject: 'Add launcher',
        author: 'Tobil',
        relative: '2 hours ago',
      },
      checkedAt: 1234,
    });
  });

  it('reports a clean tree and handles a repository with no commits', () => {
    const status = parseGitStatus('## main\n', '', 99);
    expect(status.dirty).toBe(false);
    expect(status.staged + status.unstaged + status.untracked).toBe(0);
    expect(status.lastCommit).toBeNull();
  });
});

function runnerFrom(map: (args: readonly string[]) => Promise<{ stdout: string; stderr: string }>): GitRunner {
  return (args) => map(args);
}

describe('readGitStatus', () => {
  it('returns parsed metadata with only fixed read-only git arguments', async () => {
    const calls: string[][] = [];
    const run = runnerFrom(async (args) => {
      calls.push([...args]);
      return args[0] === 'status'
        ? { stdout: STATUS_WITH_UPSTREAM, stderr: '' }
        : { stdout: LOG_SAMPLE, stderr: '' };
    });
    const result = await readGitStatus('C:\\project', { run, now: () => 500 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(GitStatusResponseSchema.safeParse(result).success).toBe(true);
      expect(result.status.branch).toBe('main');
      expect(result.status.lastCommit?.subject).toBe('Add launcher');
    }
    expect(calls[0]).toEqual(['status', '--porcelain=v1', '--branch']);
    expect(calls[1]?.[0]).toBe('log');
  });

  it('distinguishes missing git from a folder that is not a repository', async () => {
    const missing = await readGitStatus('C:\\project', {
      run: async () => {
        throw Object.assign(new Error('spawn git ENOENT'), { stderr: '' });
      },
    });
    expect(missing).toMatchObject({ ok: false, code: 'GIT_MISSING' });

    const notRepo = await readGitStatus('C:\\project', {
      run: async () => {
        throw Object.assign(new Error('Command failed'), {
          stderr: 'fatal: not a git repository (or any of the parent directories): .git',
        });
      },
    });
    expect(notRepo).toMatchObject({ ok: false, code: 'NOT_A_REPO' });

    const failed = await readGitStatus('C:\\project', {
      run: async () => {
        throw new Error('permission denied');
      },
    });
    expect(failed).toMatchObject({ ok: false, code: 'FAILED' });
  });

  it('still succeeds when git log fails in a repository without commits', async () => {
    const result = await readGitStatus('C:\\project', {
      run: runnerFrom(async (args) => {
        if (args[0] === 'log') throw new Error('does not have any commits yet');
        return { stdout: '## No commits yet on main\n', stderr: '' };
      }),
      now: () => 1,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.status.lastCommit).toBeNull();
  });
});

describe('editor detection', () => {
  it('detects the code command through where/which', async () => {
    const probe = await detectEditor({
      where: async () => ['C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd'],
    });
    expect(probe.available).toBe(true);
    expect(probe.commandPath).toContain('code.cmd');
  });

  it('reports code as unavailable when the locator fails', async () => {
    const probe = await detectEditor({
      where: async () => {
        throw new Error('not found');
      },
    });
    expect(probe).toEqual({ available: false, commandPath: null });
  });

  it('launches the editor with the project root and refuses when code is missing', async () => {
    const launched: Array<{ executable: string; args: string[] }> = [];
    const ok = await openEditor('C:\\project', {
      where: async () => ['C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd'],
      exists: () => true,
      launch: async (executable, args) => {
        launched.push({ executable, args });
      },
    });
    expect(ok).toEqual({ ok: true });
    expect(launched).toEqual([
      {
        executable: path.resolve('C:\\Program Files\\Microsoft VS Code', 'Code.exe'),
        args: ['C:\\project'],
      },
    ]);

    const missing = await openEditor('C:\\project', {
      where: async () => {
        throw new Error('not found');
      },
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.message).toContain('code');
  });
});

class FakeIpcMain {
  handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  handle(channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>): void {
    this.handlers.set(channel, fn);
  }
}

const PROJECT = {
  id: 'launcher-fixture',
  name: 'launcher-fixture',
  path: 'C:\\project',
  stack: 'TypeScript',
  localPathHint: 'launcher-fixture',
  devCommand: 'npm run dev',
  aliases: ['launcher-fixture'],
  scripts: {
    dev: 'npm run dev',
    build: 'npm run build',
    test: 'npm test',
    lint: 'npm run lint',
    install: 'npm install',
  },
};

describe('launcher IPC', () => {
  it('serves git metadata for a registered project and rejects unknown ids', async () => {
    const fake = new FakeIpcMain();
    const { registerLauncherIpcHandlers } = await import('@/main/power/launcherIpc');
    registerLauncherIpcHandlers({
      registry: { find: (id) => (id === PROJECT.id ? PROJECT : null) },
      runGit: runnerFrom(async (args) =>
        args[0] === 'status'
          ? { stdout: STATUS_WITH_UPSTREAM, stderr: '' }
          : { stdout: LOG_SAMPLE, stderr: '' },
      ),
      now: () => 42,
      ipcMain: fake as unknown as IpcMain,
    });

    const handler = fake.handlers.get(LAUNCHER_GIT_STATUS);
    expect(handler).toBeDefined();
    const response = await handler?.({}, { projectId: PROJECT.id });
    expect(GitStatusResponseSchema.safeParse(response).success).toBe(true);
    expect(response).toMatchObject({ ok: true, status: { branch: 'main', checkedAt: 42 } });

    const unknown = await handler?.({}, { projectId: 'missing' });
    expect(unknown).toMatchObject({ ok: false, code: 'FAILED' });
  });

  it('detects the editor and opens it only for a registered project', async () => {
    const fake = new FakeIpcMain();
    const launched: string[][] = [];
    const { registerLauncherIpcHandlers } = await import('@/main/power/launcherIpc');
    registerLauncherIpcHandlers({
      registry: { find: (id) => (id === PROJECT.id ? PROJECT : null) },
      editor: {
        where: async () => ['C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd'],
        exists: () => true,
        launch: async (_executable, args) => {
          launched.push(args);
        },
      },
      ipcMain: fake as unknown as IpcMain,
    });

    await expect(fake.handlers.get(LAUNCHER_EDITOR_STATUS)?.({}, {})).resolves.toEqual({
      available: true,
    });
    await expect(
      fake.handlers.get(LAUNCHER_OPEN_EDITOR)?.({}, { projectId: PROJECT.id }),
    ).resolves.toEqual({ ok: true });
    expect(launched).toEqual([['C:\\project']]);

    await expect(
      fake.handlers.get(LAUNCHER_OPEN_EDITOR)?.({}, { projectId: 'missing' }),
    ).resolves.toMatchObject({ ok: false });
  });
});
