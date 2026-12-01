// Phase 8f — local checkpoint before high-risk commands. Non-git folders are
// refused (safest, reversible default; see docs/DECISIONS.md for the decision).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { SafetyDecision } from '@/core/safety';

export interface CheckpointResult {
  created: boolean;
  tag?: string;
  reason?: string;
}

function git(cwd: string, args: string[]): { status: number; stdout: string } {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', shell: false, windowsHide: true });
  return { status: result.status ?? -1, stdout: String(result.stdout ?? '') };
}

export function createCheckpoint(cwd: string, decision: SafetyDecision): CheckpointResult {
  void decision; // kept in the API so callers pass the triggering risk decision
  if (!decision.requiresCheckpoint) return { created: false, reason: 'not required' };
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    return { created: false, reason: 'non-git folder: checkpoint refused' };
  }
  if (git(cwd, ['status', '--porcelain']).stdout.trim()) {
    return { created: false, reason: 'working tree has uncommitted changes' };
  }
  const tag = `soren-checkpoint-${Date.now()}`;
  // A clean tree already has a stable HEAD: tag it without an empty commit.
  const tagged = git(cwd, ['tag', tag]);
  if (tagged.status !== 0) return { created: false, reason: 'git tag failed' };
  return { created: true, tag };
}

export function restoreCheckpoint(cwd: string, tag: string): boolean {
  return git(cwd, ['reset', '--hard', tag]).status === 0;
}
