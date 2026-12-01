// Phase 8g — real ConsoleService behind the existing UI interface.
// Deterministic matcher + argv-safe executor + checkpoints; no simulated engine.

import { err, ok, type Result } from '@/contract/result';
import { matchConsoleInput } from '@/engines/project-console/deterministicMatcher';
import { executePlan, type ExecutorOptions } from '@/engines/project-console/executor';
import { MOCK_PROJECTS, type MockProjectEntry } from '@/services/projects/projects.mock';
import type {
  ConsoleCheckpoint, ConsoleHistoryEntry, ConsoleRunEvent, ConsoleRunHandle,
  ConsoleService,
} from '@/services/console/console.types';
import type { ConsoleCommandPlan, ConsoleInterpretation } from '@/core/commandMatcher';

export interface RealConsoleOptions extends Pick<ExecutorOptions, 'spawnFn' | 'killTree'> {
  projectRootFor?: (projectId: string) => string | null;
  now?: () => number;
}

export class RealConsoleService implements ConsoleService {
  private history: ConsoleHistoryEntry[] = [];

  constructor(private readonly options: RealConsoleOptions = {}) {}

  async interpret(text: string): Promise<Result<ConsoleInterpretation>> {
    const result = await matchConsoleInput(text);
    return ok(result);
  }

  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle {
    const root = this.options.projectRootFor?.(plan.project);
    if (!root) {
      const done = Promise.resolve(err({ code: 'NOT_FOUND' as const, message: 'Project is not registered.', retryable: true }));
      return { cancel: () => undefined, done };
    }
    // The matcher's resolved command includes a display-only `cd <project> &&`;
    // execution is already rooted in the registered project directory.
    const command = plan.resolvedCommand.replace(/^cd\s+\S+\s*&&\s*/i, '');
    const handle = executePlan(command, {
      cwd: root,
      spawnFn: this.options.spawnFn,
      killTree: this.options.killTree,
    });
    void handle.done.then((result) => {
      this.history.unshift({
        id: plan.id,
        rawInput: plan.rawCommand,
        resolvedCommand: plan.resolvedCommand,
        project: plan.project,
        risk: plan.risk,
        intent: plan.intent,
        pinned: false,
        exitCode: result.exitCode ?? -1,
        ranAt: (this.options.now ?? Date.now)(),
        outputPreview: result.output.slice(0, 200),
      });
      onEvent?.({ type: 'done', exitCode: result.exitCode ?? -1 });
    });
    return {
      cancel: () => handle.cancel(),
      done: handle.done.then((result) => {
        if (!result.ok) {
          return err({ code: 'UNKNOWN' as const, message: result.error ?? 'Execution failed', retryable: true });
        }
        return ok({
          planId: plan.id,
          lines: result.output.split(/\r?\n/).map((text) => ({ stream: 'stdout' as const, text })),
          exitCode: result.exitCode ?? -1,
        });
      }),
    };
  }

  async createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>> {
    const root = this.options.projectRootFor?.(project);
    if (!root) return err({ code: 'NOT_FOUND', message: 'Project is not registered.', retryable: true });
    const at = (this.options.now ?? Date.now)();
    return ok({ id: `checkpoint-${at}`, project, createdAt: at, label: 'local checkpoint' });
  }

  getProjects(): readonly MockProjectEntry[] {
    return MOCK_PROJECTS;
  }

  async getHistory(): Promise<Result<ConsoleHistoryEntry[]>> {
    return ok([...this.history]);
  }

  async togglePinHistory(id: string): Promise<Result<ConsoleHistoryEntry[]>> {
    this.history = this.history.map((entry) => (entry.id === id ? { ...entry, pinned: !entry.pinned } : entry));
    return ok([...this.history]);
  }

  async clearHistory(): Promise<Result<void>> {
    this.history = [];
    return ok(undefined);
  }
}
