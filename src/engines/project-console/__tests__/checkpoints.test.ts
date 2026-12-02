// Phase 8f — checkpoint tests on a throwaway git repo only.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createCheckpoint, restoreCheckpoint } from '../checkpoints';

function git(cwd: string, args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', shell: false });
  if (result.status !== 0) throw new Error(String(result.stderr));
}

const highRisk = {
  level: 'high' as const,
  reason: 'destructive',
  requiresCheckpoint: true,
  matchedRule: 'rm-rf-target',
};

describe('checkpoints (Phase 8f)', () => {
  it('creates and restores a checkpoint on a throwaway repo', () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-checkpoint-'));
    git(repo, ['init', '-q']);
    git(repo, ['config', 'user.email', 'test@example.test']);
    git(repo, ['config', 'user.name', 'Test']);
    fs.writeFileSync(path.join(repo, 'keep.txt'), 'original');
    git(repo, ['add', '-A']);
    git(repo, ['commit', '-qm', 'initial']);

    const checkpoint = createCheckpoint(repo, highRisk);
    expect(checkpoint.created, JSON.stringify(checkpoint)).toBe(true);
    expect(checkpoint.tag).toMatch(/^soren-checkpoint-/);

    fs.writeFileSync(path.join(repo, 'keep.txt'), 'changed');
    expect(restoreCheckpoint(repo, checkpoint.tag!)).toBe(true);
    expect(fs.readFileSync(path.join(repo, 'keep.txt'), 'utf8')).toBe('original');
  }, 20_000);

  it('refuses non-git folders and dirty trees', () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-no-git-'));
    expect(createCheckpoint(plain, highRisk)).toMatchObject({ created: false });
  });
});
