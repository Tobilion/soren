import {
  err,
  ok,
  type CommandExecutionOutput,
  type CommandOutputLine,
  type Result,
  type StorageService,
} from '@/contract';
import { nowMs } from '@/core/clock';
import { interpretConsoleInput, type ConsoleCommandPlan, type ConsoleInterpretation } from '@/core/commandMatcher';
import { classifyCommandRisk } from '@/core/safety';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import { MOCK_PROJECTS } from '@/services/projects/projects.mock';
import type { ConsolePreflightResult, ConsoleProject } from '@/contract/consoleEngine';
import type {
  ConsoleCheckpoint,
  ConsoleHistoryEntry,
  ConsoleRunEvent,
  ConsoleRunHandle,
  ConsoleService,
} from './console.types';

const SEED_HISTORY: ConsoleHistoryEntry[] = [
  {
    id: 'hist-seed-1',
    rawInput: 'git status',
    resolvedCommand: 'git status',
    project: 'oja',
    risk: 'low',
    intent: 'git_status',
    pinned: true,
    exitCode: 0,
    ranAt: 1_760_000_000_000,
    outputPreview: 'On branch main · 2 modified files',
  },
  {
    id: 'hist-seed-2',
    rawInput: 'npm run build',
    resolvedCommand: 'npm run build',
    project: 'oja',
    risk: 'low',
    intent: 'build_project',
    pinned: false,
    exitCode: 0,
    ranAt: 1_759_996_400_000,
    outputPreview: 'dist/ built in 840 ms',
  },
  {
    id: 'hist-seed-3',
    rawInput: 'docker compose up',
    resolvedCommand: 'docker compose up',
    project: 'netpulse',
    risk: 'medium',
    intent: 'raw_command',
    pinned: false,
    exitCode: 0,
    ranAt: 1_759_992_000_000,
    outputPreview: 'netpulse-api ready on :5000',
  },
  {
    id: 'hist-seed-4',
    rawInput: 'python main.py',
    resolvedCommand: 'python main.py',
    project: 'netpulse',
    risk: 'medium',
    intent: 'dev_server',
    pinned: false,
    exitCode: 0,
    ranAt: 1_759_988_000_000,
    outputPreview: 'Serving NetPulse probe worker on :5000',
  },
];

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildStreamLines(plan: ConsoleCommandPlan, checkpointId?: string): CommandOutputLine[] {
  const lines: CommandOutputLine[] = [
    {
      stream: 'info',
      text: `\x1b[36m[soren]\x1b[0m project=${plan.project} risk=${plan.risk}`,
    },
    { stream: 'stdout', text: `$ ${plan.resolvedCommand}` },
  ];

  if (checkpointId) {
    lines.push({
      stream: 'info',
      text: `\x1b[33m[checkpoint]\x1b[0m saved ${checkpointId} before execution`,
    });
  }

  if (plan.intent === 'dev_server' || /\bnpm\s+run\s+dev\b|\bpython\s+main\.py\b/i.test(plan.resolvedCommand)) {
    lines.push(
      { stream: 'stdout', text: '\x1b[32mVITE v8.3.0\x1b[0m  ready in \x1b[1m242 ms\x1b[0m' },
      { stream: 'stdout', text: `  ➜  Local:   \x1b[36mhttp://localhost:5173/\x1b[0m (${plan.project})` },
      { stream: 'stdout', text: '\x1b[90m  commit 8f3b2c1a9d4e701234567890abcdef1234567890 · session 550e8400-e29b-41d4-a716-446655440000\x1b[0m' },
    );
  } else if (plan.intent === 'run_tests' || /\b(test|vitest|pytest)\b/i.test(plan.resolvedCommand)) {
    lines.push(
      { stream: 'stdout', text: `\x1b[32m✓\x1b[0m src/core.test.ts (14 tests) 38ms` },
      { stream: 'stdout', text: `\x1b[32m✓\x1b[0m src/api.test.ts (9 tests) 24ms` },
      { stream: 'info', text: `TEST_TOKEN=${['ghp_', '1234567890abcdefghij', '1234567890abcd'].join('')} (mock fixture)` },
      { stream: 'stdout', text: '\x1b[32mTest Files  2 passed (2) · Tests  23 passed (23)\x1b[0m' },
    );
  } else if (plan.intent === 'git_status' || /\bgit\s+status\b/i.test(plan.resolvedCommand)) {
    lines.push(
      { stream: 'stdout', text: `On branch \x1b[32mmain\x1b[0m (${plan.project})` },
      { stream: 'stdout', text: 'Your branch is up to date with \x1b[36morigin/main\x1b[0m.' },
      { stream: 'stdout', text: '  \x1b[33mmodified:\x1b[0m   src/App.tsx' },
      { stream: 'stdout', text: '  \x1b[32mnew file:\x1b[0m   src/utils/health.ts' },
    );
  } else if (plan.intent === 'build_project') {
    lines.push(
      { stream: 'stdout', text: `\x1b[36mvite build\x1b[0m transforming modules in ${plan.project}...` },
      { stream: 'stdout', text: 'dist/index.html                0.68 kB' },
      { stream: 'stdout', text: 'dist/assets/index-b8a2.js     184.20 kB' },
      { stream: 'stdout', text: '\x1b[32m✓ built in 790 ms\x1b[0m' },
    );
  } else if (plan.intent === 'install_deps') {
    lines.push(
      { stream: 'stdout', text: `resolving packages for ${plan.project}...` },
      { stream: 'stdout', text: '\x1b[32madded 18 packages in 1.2s\x1b[0m' },
      { stream: 'stdout', text: 'found \x1b[32m0\x1b[0m vulnerabilities' },
    );
  } else if (plan.intent === 'lint_project') {
    lines.push(
      { stream: 'stdout', text: `eslint . (${plan.project})` },
      { stream: 'stdout', text: '\x1b[32m✓ 0 errors, 0 warnings\x1b[0m' },
    );
  } else {
    lines.push({
      stream: 'stdout',
      text: `\x1b[32mCompleted\x1b[0m "${plan.resolvedCommand}" cleanly (exit 0).`,
    });
  }

  return lines;
}

export class MockConsoleService implements ConsoleService {
  private readonly getStorage: () => StorageService;

  constructor(getStorage: () => StorageService) {
    this.getStorage = getStorage;
  }

  getProjects(): readonly ConsoleProject[] {
    return MOCK_PROJECTS.map((project) => ({ ...project, path: '' }));
  }

  async refreshProjects(): Promise<Result<readonly ConsoleProject[]>> {
    return ok(this.getProjects());
  }

  async registerPickedProject(): Promise<Result<ConsoleProject | null>> {
    return ok(null);
  }

  async removeProject(): Promise<Result<void>> {
    return err({ code: 'NOT_FOUND', message: 'Mock projects cannot be removed.', retryable: false });
  }

  async interpret(text: string): Promise<Result<ConsoleInterpretation>> {
    const controls = getMockControls();
    if (controls.consoleFaultMode === 'loading') {
      await waitMs(450);
    } else if (controls.consoleFaultMode === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Console command matcher failed (mock fault).',
        retryable: true,
      });
    }
    return ok(interpretConsoleInput(text));
  }

  async preflight(plan: ConsoleCommandPlan): Promise<Result<ConsolePreflightResult>> {
    return ok({ ok: true, cwd: plan.cwd });
  }

  async createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>> {
    const ts = nowMs();
    return ok({
      id: `ckpt-${project}-${ts.toString(36)}`,
      project,
      createdAt: ts,
      label: `Snapshot for ${project}`,
    });
  }

  async getHistory(): Promise<Result<ConsoleHistoryEntry[]>> {
    const controls = getMockControls();
    if (controls.consoleFaultMode === 'empty') {
      return ok([]);
    }
    if (controls.consoleFaultMode === 'loading') {
      await waitMs(450);
    }
    if (controls.consoleFaultMode === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Could not read console history from storage.',
        retryable: true,
      });
    }

    const res = await this.getStorage().get<ConsoleHistoryEntry[]>(STORAGE_KEYS.CONSOLE_HISTORY);
    if (!res.ok) return err(res.error);
    if (Array.isArray(res.value)) {
      return ok(res.value);
    }
    await this.getStorage().set(STORAGE_KEYS.CONSOLE_HISTORY, SEED_HISTORY);
    return ok(SEED_HISTORY);
  }

  async togglePinHistory(id: string): Promise<Result<ConsoleHistoryEntry[]>> {
    const res = await this.getHistory();
    if (!res.ok) return res;
    const next = res.value.map((entry) =>
      entry.id === id ? { ...entry, pinned: !entry.pinned } : entry,
    );
    await this.getStorage().set(STORAGE_KEYS.CONSOLE_HISTORY, next);
    return ok(next);
  }

  async clearHistory(): Promise<Result<void>> {
    await this.getStorage().set(STORAGE_KEYS.CONSOLE_HISTORY, []);
    return ok(undefined);
  }

  private async appendHistory(entry: ConsoleHistoryEntry): Promise<void> {
    const existing = await this.getStorage().get<ConsoleHistoryEntry[]>(STORAGE_KEYS.CONSOLE_HISTORY);
    const base = existing.ok && Array.isArray(existing.value) ? existing.value : SEED_HISTORY;
    const next = [entry, ...base.filter((item) => item.id !== entry.id)].slice(0, 60);
    await this.getStorage().set(STORAGE_KEYS.CONSOLE_HISTORY, next);
  }

  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle {
    // HARD INVARIANT: blocked commands have ZERO execution path in code.
    const rawSafety = classifyCommandRisk(plan.rawCommand);
    const resolvedSafety = classifyCommandRisk(plan.resolvedCommand);
    if (
      plan.risk === 'blocked' ||
      rawSafety.level === 'blocked' ||
      resolvedSafety.level === 'blocked'
    ) {
      const reason =
        plan.reason || rawSafety.reason || resolvedSafety.reason || 'Blocked by safety rules.';
      onEvent?.({ type: 'error', message: `Blocked command refused: ${reason}` });
      return {
        cancel: () => {},
        done: Promise.resolve(
          err({
            code: 'DENIED',
            message: `Blocked command refused: ${reason}`,
            retryable: false,
          }),
        ),
      };
    }

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const cancel = () => {
      cancelled = true;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const done = (async (): Promise<Result<CommandExecutionOutput>> => {
      const controls = getMockControls();
      if (controls.consoleFaultMode === 'stream-fail') {
        const line: CommandOutputLine = {
          stream: 'stderr',
          text: '\x1b[31merror:\x1b[0m mock worker stream disconnected unexpectedly (EPIPE)',
        };
        onEvent?.({ type: 'line', line });
        onEvent?.({ type: 'error', message: 'Command stream interrupted.' });
        return err({
          code: 'TIMEOUT',
          message: 'Command stream interrupted by mock fault.',
          retryable: true,
        });
      }

      let checkpointId: string | undefined;
      if (plan.risk === 'high') {
        const ckpt = await this.createCheckpoint(plan.project);
        if (ckpt.ok) checkpointId = ckpt.value.id;
      }

      const initialLines = buildStreamLines(plan, checkpointId);
      const emitted: CommandOutputLine[] = [];

      for (const line of initialLines) {
        if (cancelled) break;
        emitted.push(line);
        onEvent?.({ type: 'line', line });
        await waitMs(40);
      }

      // Long-running mock stream ticks until Stop is clicked or 8 ticks complete
      if (plan.longRunning && !cancelled) {
        for (let tick = 1; tick <= 8; tick += 1) {
          if (cancelled) break;
          await new Promise<void>((resolve) => {
            timerId = setTimeout(() => {
              timerId = null;
              resolve();
            }, 900);
          });
          if (cancelled) break;
          const hb: CommandOutputLine = {
            stream: 'info',
            text: `\x1b[90m[watch:${plan.project}]\x1b[0m heartbeat #${tick} · 0 errors`,
          };
          emitted.push(hb);
          onEvent?.({ type: 'line', line: hb });
        }
      }

      const exitCode = cancelled ? 130 : 0;
      if (cancelled) {
        const stopLine: CommandOutputLine = {
          stream: 'stderr',
          text: `\x1b[33m[stopped]\x1b[0m process terminated by user (SIGINT, exit ${exitCode})`,
        };
        emitted.push(stopLine);
        onEvent?.({ type: 'line', line: stopLine });
      }

      onEvent?.({ type: 'done', exitCode });

      const lastStdout = [...emitted].reverse().find((l) => l.stream !== 'info') ?? emitted[emitted.length - 1];
      await this.appendHistory({
        id: `hist-${nowMs()}-${Math.random().toString(36).slice(2, 6)}`,
        rawInput: plan.rawCommand,
        resolvedCommand: plan.resolvedCommand,
        project: plan.project,
        risk: plan.risk,
        intent: plan.intent,
        pinned: false,
        exitCode,
        ranAt: nowMs(),
        outputPreview: lastStdout?.text.replace(/\x1b\[[0-9;]*m/g, '') ?? 'Done', // eslint-disable-line no-control-regex
      });

      return ok({ planId: plan.id, lines: emitted, exitCode });
    })();

    return { cancel, done };
  }
}
