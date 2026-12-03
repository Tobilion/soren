// Phase 8d port of Local Project Console matcher-battery rows that Soren's
// deterministic grammar can evaluate without the semantic embedding model.
//
// Source (read-only): C:/Users/tobil/Desktop/Projects/Project console/server/scripts/
// batteries/matcherBatteries.js. The file has 516 active rows across 45 batteries;
// 24 rows map onto intents Soren implements (run_project -> dev_server, run_tests,
// system.chit_chat.git_status -> git_status), and all 24 run deterministically here.
// The remaining 492 rows are NOT RUN: 7 are NLP-GATE unit rows with no Soren
// equivalent, 7 are multi-intent, 72 are how-to/knowledge answers, and 406 target
// intents Soren does not implement or need the semantic ranking stage.

import { describe, expect, it } from 'vitest';
import type { ConsoleIntent } from '@/core/commandMatcher';
import { matchConsoleInput } from '../deterministicMatcher';
import type { MockProjectEntry } from '@/services/projects/projects.mock';

const PROJECT: MockProjectEntry = {
  id: 'netpulse',
  name: 'NetPulse',
  localPathHint: 'netpulse',
  stack: 'React + Vite',
  aliases: ['netpulse'],
  devCommand: 'npm run dev',
  scripts: {
    dev: 'npm run dev',
    build: 'npm run build',
    test: 'npm test',
    lint: 'npm run lint',
    install: 'npm install',
  },
};

interface PortedCase {
  /** Battery name and exact input, kept verbatim from the LPC source. */
  source: string;
  phrase: string;
  lpcExpect: string;
  intent: ConsoleIntent;
  resolved: string;
}

const CASES: PortedCase[] = [
  // CONTROL battery
  { source: 'CONTROL', phrase: 'run the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'CONTROL', phrase: 'run the server', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'CONTROL', phrase: 'run this project', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'CONTROL', phrase: 'run the tests', lpcExpect: 'BUILTIN=run_tests', intent: 'run_tests', resolved: 'npm test' },
  {
    source: 'CONTROL',
    phrase: 'check git status',
    lpcExpect: 'BUILTIN=system.chit_chat.git_status',
    intent: 'git_status',
    resolved: 'git status',
  },
  // PHASE1 battery
  { source: 'PHASE1', phrase: 'run pytest', lpcExpect: 'BUILTIN=run_tests', intent: 'run_tests', resolved: 'npm test' },
  {
    source: 'PHASE1',
    phrase: 'run the test suite',
    lpcExpect: 'BUILTIN=run_tests',
    intent: 'run_tests',
    resolved: 'npm test',
  },
  // AUDIT-2026-08-26 battery
  { source: 'AUDIT-2026-08-26', phrase: 'run tests', lpcExpect: 'BUILTIN=run_tests', intent: 'run_tests', resolved: 'npm test' },
  { source: 'AUDIT-2026-08-26', phrase: 'run test', lpcExpect: 'BUILTIN=run_tests', intent: 'run_tests', resolved: 'npm test' },
  // BASICS / MUST_NOT_STEAL batteries
  { source: 'BASICS', phrase: 'open the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  {
    source: 'MUST_NOT_STEAL',
    phrase: 'open the project',
    lpcExpect: 'BUILTIN=run_project',
    intent: 'dev_server',
    resolved: 'npm run dev',
  },
  // MATCHDAY battery
  { source: 'MATCHDAY', phrase: 'run server', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  {
    source: 'MATCHDAY',
    phrase: 'run its server',
    lpcExpect: 'BUILTIN=run_project',
    intent: 'dev_server',
    resolved: 'npm run dev',
  },
  // MATCHER-DISPATCH battery
  {
    source: 'MATCHER-DISPATCH',
    phrase: 'run the site please',
    lpcExpect: 'BUILTIN=run_project',
    intent: 'dev_server',
    resolved: 'npm run dev',
  },
  // HOWTO battery
  { source: 'HOWTO', phrase: 'run the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  {
    source: 'HOWTO',
    phrase: 'run this project',
    lpcExpect: 'BUILTIN=run_project',
    intent: 'dev_server',
    resolved: 'npm run dev',
  },
  { source: 'HOWTO', phrase: 'run the project', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'HOWTO', phrase: 'start the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'HOWTO', phrase: 'start the app', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'HOWTO', phrase: 'launch the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'HOWTO', phrase: 'run the app', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  { source: 'HOWTO', phrase: 'run the tests', lpcExpect: 'BUILTIN=run_tests', intent: 'run_tests', resolved: 'npm test' },
  // OPEN-WITH / STOP-SYNONYM batteries
  { source: 'OPEN-WITH', phrase: 'open the site', lpcExpect: 'BUILTIN=run_project', intent: 'dev_server', resolved: 'npm run dev' },
  {
    source: 'STOP-SYNONYM',
    phrase: 'open the site',
    lpcExpect: 'BUILTIN=run_project',
    intent: 'dev_server',
    resolved: 'npm run dev',
  },
];

describe('LPC matcher battery port (Phase 8d)', () => {
  it('runs every portable LPC row without the semantic model', async () => {
    expect(CASES).toHaveLength(24);
    for (const testCase of CASES) {
      const result = await matchConsoleInput(testCase.phrase, { projects: [PROJECT] });
      const label = `[${testCase.source}] ${testCase.phrase} (LPC ${testCase.lpcExpect})`;
      expect(result.engine, label).toBe('deterministic');
      expect(result.status, label).toBe('matched');
      if (result.status !== 'matched') continue;
      expect(result.plan.intent, label).toBe(testCase.intent);
      expect(result.plan.project, label).toBe(PROJECT.id);
      expect(result.plan.cwd, label).toBe(PROJECT.localPathHint);
      expect(result.plan.resolvedCommand, label).toBe(testCase.resolved);
      expect(result.plan.resolvedCommand, label).not.toContain('cd ~/');
    }
  });

  it('shows the registered absolute cwd and a real command, never a fake cd prefix', async () => {
    const registered = { ...PROJECT, path: 'C:/Projects/netpulse' };
    const result = await matchConsoleInput('run the site', { projects: [registered] });
    expect(result.status).toBe('matched');
    if (result.status !== 'matched') return;
    expect(result.plan.cwd).toBe('C:/Projects/netpulse');
    expect(result.plan.resolvedCommand).toBe('npm run dev');
    expect(result.plan.resolvedCommand).not.toContain('cd ');
  });
});
