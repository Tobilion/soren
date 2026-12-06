// Phase 10e — read-only git metadata for the project launcher.
//
// Only fixed, read-only git commands are used. No shell is involved and the
// renderer cannot pass arbitrary arguments. Missing git and non-repository
// folders are reported distinctly so the UI can explain them.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitStatus, GitStatusResponse } from '@/contract/powerLauncher';

const execFileAsync = promisify(execFile);

export interface GitCommandResult {
  stdout: string;
  stderr: string;
}

export type GitRunner = (args: readonly string[], cwd: string) => Promise<GitCommandResult>;

const defaultRunner: GitRunner = async (args, cwd) => {
  const result = await execFileAsync('git', [...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });
  return { stdout: result.stdout, stderr: result.stderr };
};

interface ParsedBranch {
  branch: string | null;
  detached: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
}

export function parseGitBranchLine(line: string): ParsedBranch {
  const header = line.replace(/^##\s*/, '').trim();
  if (!header || /^HEAD \(no branch\)$/.test(header)) {
    return { branch: null, detached: true, upstream: null, ahead: 0, behind: 0 };
  }
  const noCommits = /^No commits yet on (.+)$/.exec(header);
  if (noCommits) {
    return { branch: noCommits[1]!.trim(), detached: false, upstream: null, ahead: 0, behind: 0 };
  }
  const counts = /\[([^\]]+)\]/.exec(header);
  const ahead = Number(/ahead (\d+)/.exec(counts?.[1] ?? '')?.[1] ?? 0);
  const behind = Number(/behind (\d+)/.exec(counts?.[1] ?? '')?.[1] ?? 0);
  const withoutCounts = header.replace(/\s*\[[^\]]*\]\s*$/, '');
  const [branchPart, upstreamPart] = withoutCounts.split('...');
  return {
    branch: branchPart?.trim() || null,
    detached: false,
    upstream: upstreamPart?.trim() || null,
    ahead,
    behind,
  };
}

export function parseGitStatus(
  statusOutput: string,
  logOutput: string,
  checkedAt: number,
): GitStatus {
  const lines = statusOutput.split(/\r?\n/);
  const header = lines.find((line) => line.startsWith('## ')) ?? '## HEAD (no branch)';
  const branch = parseGitBranchLine(header);

  let staged = 0;
  let unstaged = 0;
  let untracked = 0;
  for (const line of lines) {
    if (!line || line.startsWith('## ')) continue;
    const index = line[0] ?? ' ';
    const worktree = line[1] ?? ' ';
    if (index === '?' && worktree === '?') {
      untracked += 1;
      continue;
    }
    if (index !== ' ' && index !== '?') staged += 1;
    if (worktree !== ' ' && worktree !== '?') unstaged += 1;
  }

  const commitFields = logOutput.split('\u0000');
  const lastCommit =
    commitFields.length >= 5 && commitFields[0] && commitFields[1]
      ? {
          shortHash: commitFields[1]!,
          subject: commitFields[2] ?? '',
          author: commitFields[3] ?? '',
          relative: commitFields[4] ?? '',
        }
      : null;

  return {
    branch: branch.branch,
    detached: branch.detached,
    upstream: branch.upstream,
    ahead: branch.ahead,
    behind: branch.behind,
    dirty: staged + unstaged + untracked > 0,
    staged,
    unstaged,
    untracked,
    lastCommit,
    checkedAt,
  };
}

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const stderr = (error as NodeJS.ErrnoException & { stderr?: string }).stderr;
  return `${error.message}\n${stderr ?? ''}`;
}

export async function readGitStatus(
  root: string,
  options: { run?: GitRunner; now?: () => number } = {},
): Promise<GitStatusResponse> {
  const run = options.run ?? defaultRunner;
  const checkedAt = (options.now ?? Date.now)();

  let status: GitCommandResult;
  try {
    status = await run(['status', '--porcelain=v1', '--branch'], root);
  } catch (error) {
    const text = errorText(error);
    if (/ENOENT|not recognized as an internal or external command/i.test(text)) {
      return {
        ok: false,
        code: 'GIT_MISSING',
        message: 'Git is not installed or is not on PATH.',
      };
    }
    if (/not a git repository/i.test(text)) {
      return {
        ok: false,
        code: 'NOT_A_REPO',
        message: 'This project is not inside a git repository.',
      };
    }
    return { ok: false, code: 'FAILED', message: text.split('\n')[0] || 'git status failed.' };
  }

  // A repository with no commits has no log entry; that is not an error.
  const logOutput = await run(
    ['log', '-1', '--pretty=format:%H%x00%h%x00%s%x00%an%x00%ar'],
    root,
  ).then(
    (log) => log.stdout,
    () => '',
  );

  return { ok: true, status: parseGitStatus(status.stdout, logOutput, checkedAt) };
}
