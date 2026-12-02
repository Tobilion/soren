// Phase 8d — characterization subset from Local Project Console matcher
// batteries (docs/audit/console-PARITY.md §1) + AI-must-not-run-first stub.

import { describe, expect, it, vi } from 'vitest';
import { matchConsoleInput } from '../deterministicMatcher';

const CASES: Array<{ phrase: string; status: string; intent?: string; project?: string }> = [
  { phrase: 'start the dev server for oja', status: 'matched', intent: 'dev_server', project: 'oja' },
  { phrase: 'dev server for covenant-portal', status: 'matched', intent: 'dev_server', project: 'covenant-portal' },
  { phrase: 'run tests in oja', status: 'matched', intent: 'run_tests', project: 'oja' },
  { phrase: 'git status', status: 'matched', intent: 'git_status', project: 'oja' },
  { phrase: 'install deps in oja', status: 'matched', intent: 'install_deps', project: 'oja' },
  { phrase: 'build oja', status: 'matched', intent: 'build_project', project: 'oja' },
  { phrase: 'npm run dev', status: 'matched' },
  { phrase: 'npm install', status: 'matched' },
  { phrase: 'git reset --hard', status: 'matched' },
  { phrase: 'rm -rf /', status: 'matched' },
  { phrase: 'what is the meaning of life', status: 'no-match' },
];

describe('deterministic matcher port (Phase 8d)', () => {
  it('matches the LPC battery subset with AI disabled', async () => {
    for (const testCase of CASES) {
      const result = await matchConsoleInput(testCase.phrase);
      expect(result.status, testCase.phrase).toBe(testCase.status);
      expect(result.engine, testCase.phrase).toBe(result.status === 'no-match' ? 'none' : 'deterministic');
      if (result.status === 'matched' && testCase.intent) {
        expect(result.plan.intent, testCase.phrase).toBe(testCase.intent);
      }
      if (result.status === 'matched' && testCase.project) {
        expect(result.plan.project, testCase.phrase).toBe(testCase.project);
      }
    }
  });

  it('FAILS if AI is called before deterministic matching', async () => {
    const ai = vi.fn(async () => ({ status: 'no-match' as const, rawInput: '', message: 'ai', suggestions: [], aiHelperStatus: 'not-configured' as const }));
    for (const testCase of CASES.filter((entry) => entry.status === 'matched')) {
      await matchConsoleInput(testCase.phrase, { aiEnabled: true, aiMatcher: ai });
    }
    expect(ai).not.toHaveBeenCalled();
  });

  it('only uses AI when explicitly enabled and deterministic matching found nothing', async () => {
    const ai = vi.fn(async () => ({ status: 'no-match' as const, rawInput: 'x', message: 'ai decided', suggestions: [], aiHelperStatus: 'not-configured' as const }));
    const result = await matchConsoleInput('what is the meaning of life', { aiEnabled: true, aiMatcher: ai });
    expect(ai).toHaveBeenCalledTimes(1);
    expect(result.engine).toBe('ai');
  });

  it('does not invent a project when the registry is empty', async () => {
    const result = await matchConsoleInput('git status', { projects: [] });
    expect(result.status).toBe('no-match');
    expect(result.engine).toBe('none');
  });
});
