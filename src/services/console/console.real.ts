// Phase 8g — real ConsoleService behind the existing UI interface.
// Execution and project storage live in main; this class only speaks typed IPC.

import { err, ok, type CommandExecutionOutput, type CommandOutputLine, type Result } from '@/contract';
import {
  CONSOLE_CANCEL,
  CONSOLE_CHECKPOINT,
  CONSOLE_PICK_FOLDER,
  CONSOLE_PREFLIGHT,
  CONSOLE_PROJECT_REGISTER,
  CONSOLE_PROJECT_REMOVE,
  CONSOLE_PROJECTS_LIST,
  CONSOLE_RUN,
  CONSOLE_RUN_EVENT,
  type ConsolePreflightResult,
  type ConsoleProject,
  type ConsoleRunEventPayload,
} from '@/contract/consoleEngine';
import { matchConsoleInput } from '@/engines/project-console/deterministicMatcher';
import type {
  ConsoleCheckpoint, ConsoleHistoryEntry, ConsoleRunEvent, ConsoleRunHandle,
  ConsoleService,
} from '@/services/console/console.types';
import type { ConsoleCommandPlan, ConsoleInterpretation } from '@/core/commandMatcher';

export interface ConsoleTransport {
  invoke<T>(channel: string, input: unknown): Promise<T>;
  on<T>(channel: string, callback: (payload: T) => void): () => void;
}

export interface RealConsoleOptions {
  initialProjects?: readonly ConsoleProject[];
  now?: () => number;
}

interface RegisterResponse {
  ok: boolean;
  project?: ConsoleProject;
  message?: string;
}

export class RealConsoleService implements ConsoleService {
  private history: ConsoleHistoryEntry[] = [];
  private projects: ConsoleProject[];

  constructor(
    private readonly transport: ConsoleTransport,
    private readonly options: RealConsoleOptions = {},
  ) {
    this.projects = [...(options.initialProjects ?? [])];
  }

  async interpret(text: string): Promise<Result<ConsoleInterpretation>> {
    if (this.projects.length === 0) await this.refreshProjects();
    const result = await matchConsoleInput(text, { projects: this.projects });
    return ok(result);
  }

  async preflight(plan: ConsoleCommandPlan): Promise<Result<ConsolePreflightResult>> {
    try {
      const result = await this.transport.invoke<ConsolePreflightResult>(CONSOLE_PREFLIGHT, {
        project: plan.project,
        command: plan.resolvedCommand,
        cwd: plan.cwd,
      });
      return ok(result);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
      });
    }
  }

  getProjects(): readonly ConsoleProject[] {
    return [...this.projects];
  }

  async refreshProjects(): Promise<Result<readonly ConsoleProject[]>> {
    try {
      const response = await this.transport.invoke<{ projects: ConsoleProject[] }>(
        CONSOLE_PROJECTS_LIST,
        {},
      );
      this.projects = response.projects;
      return ok([...this.projects]);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
      });
    }
  }

  async registerPickedProject(): Promise<Result<ConsoleProject | null>> {
    try {
      const picked = await this.transport.invoke<{ canceled: boolean; path: string | null }>(
        CONSOLE_PICK_FOLDER,
        {},
      );
      if (picked.canceled || !picked.path) return ok(null);
      const response = await this.transport.invoke<RegisterResponse>(CONSOLE_PROJECT_REGISTER, {
        path: picked.path,
      });
      if (!response.ok || !response.project) {
        return err({
          code: 'INVALID',
          message: response.message ?? 'Project could not be registered.',
          retryable: false,
        });
      }
      await this.refreshProjects();
      return ok(response.project);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: error instanceof Error ? error.message : String(error),
        retryable: false,
      });
    }
  }

  async removeProject(id: string): Promise<Result<void>> {
    try {
      const response = await this.transport.invoke<{ ok: boolean }>(CONSOLE_PROJECT_REMOVE, { id });
      if (!response.ok) {
        return err({ code: 'NOT_FOUND', message: 'Project is not registered.', retryable: false });
      }
      await this.refreshProjects();
      return ok(undefined);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
      });
    }
  }

  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle {
    let runId: string | null = null;
    let canceled = false;
    let settled = false;
    const lines: CommandOutputLine[] = [];
    const early: ConsoleRunEventPayload[] = [];
    let resolveDone!: (value: Result<CommandExecutionOutput>) => void;
    const done = new Promise<Result<CommandExecutionOutput>>((resolve) => {
      resolveDone = resolve;
    });

    const finish = (result: Result<CommandExecutionOutput>): void => {
      if (settled) return;
      settled = true;
      unsubscribe();
      if (result.ok) {
        this.history.unshift({
          id: plan.id,
          rawInput: plan.rawCommand,
          resolvedCommand: plan.resolvedCommand,
          project: plan.project,
          risk: plan.risk,
          intent: plan.intent,
          pinned: false,
          exitCode: result.value.exitCode,
          ranAt: (this.options.now ?? Date.now)(),
          outputPreview: result.value.lines.map((line) => line.text).join('\n').slice(0, 200),
        });
        onEvent?.({ type: 'done', exitCode: result.value.exitCode });
      } else {
        onEvent?.({ type: 'error', message: result.error.message });
      }
      resolveDone(result);
    };

    const dispatch = (event: ConsoleRunEventPayload): void => {
      if (event.type === 'line') {
        const line: CommandOutputLine = {
          stream: event.stream ?? 'stdout',
          text: event.text ?? '',
        };
        lines.push(line);
        onEvent?.({ type: 'line', line });
        return;
      }
      if (event.type === 'error') {
        onEvent?.({
          type: 'error',
          message: event.message ?? 'Command failed.',
          exitCode: event.exitCode ?? null,
        });
        finish(err({ code: 'UNKNOWN', message: event.message ?? 'Command failed.', retryable: true }));
        return;
      }
      finish(
        ok({
          planId: plan.id,
          lines,
          exitCode: event.exitCode ?? -1,
        }),
      );
    };

    const unsubscribe = this.transport.on<ConsoleRunEventPayload>(CONSOLE_RUN_EVENT, (event) => {
      if (!runId) {
        early.push(event);
        return;
      }
      if (event.runId === runId) dispatch(event);
    });

    void (async () => {
      try {
        const started = await this.transport.invoke<
          { ok: true; runId: string } | { ok: false; message: string }
        >(CONSOLE_RUN, {
          planId: plan.id,
          project: plan.project,
          command: plan.resolvedCommand,
          cwd: plan.cwd,
        });
        if (!started.ok) {
          finish(err({ code: 'INVALID', message: started.message, retryable: false }));
          return;
        }
        runId = started.runId;
        for (const event of early) {
          if (event.runId === runId) dispatch(event);
        }
        early.length = 0;
        if (canceled) {
          void this.transport.invoke(CONSOLE_CANCEL, { runId });
        }
      } catch (error) {
        finish(
          err({
            code: 'UNKNOWN',
            message: error instanceof Error ? error.message : String(error),
            retryable: true,
          }),
        );
      }
    })();

    return {
      cancel: () => {
        canceled = true;
        if (runId) void this.transport.invoke(CONSOLE_CANCEL, { runId });
      },
      done,
    };
  }

  async createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>> {
    try {
      const response = await this.transport.invoke<
        { ok: true; checkpoint: ConsoleCheckpoint } | { ok: false; message: string }
      >(CONSOLE_CHECKPOINT, { project });
      if (!response.ok) {
        return err({ code: 'INVALID', message: response.message, retryable: false });
      }
      return ok(response.checkpoint);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: error instanceof Error ? error.message : String(error),
        retryable: true,
      });
    }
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
