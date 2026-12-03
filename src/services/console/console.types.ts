import type {
  CommandExecutionOutput,
  CommandOutputLine,
  CommandRiskLevel,
  Result,
} from '@/contract';
import type { ConsolePreflightResult, ConsoleProject } from '@/contract/consoleEngine';
import type {
  ConsoleCommandPlan,
  ConsoleIntent,
  ConsoleInterpretation,
} from '@/core/commandMatcher';

export interface ConsoleCheckpoint {
  id: string;
  project: string;
  createdAt: number;
  label: string;
}

export interface ConsoleHistoryEntry {
  id: string;
  rawInput: string;
  resolvedCommand: string;
  project: string;
  risk: CommandRiskLevel;
  intent: ConsoleIntent;
  pinned: boolean;
  exitCode: number;
  ranAt: number;
  outputPreview: string;
}

export type ConsoleRunEvent =
  | { type: 'line'; line: CommandOutputLine }
  | { type: 'done'; exitCode: number }
  | { type: 'error'; message: string; exitCode?: number | null };

export interface ConsoleRunHandle {
  cancel: () => void;
  done: Promise<Result<CommandExecutionOutput>>;
}

export interface ConsoleService {
  interpret(text: string): Promise<Result<ConsoleInterpretation>>;
  preflight(plan: ConsoleCommandPlan): Promise<Result<ConsolePreflightResult>>;
  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle;
  createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>>;
  getProjects(): readonly ConsoleProject[];
  refreshProjects(): Promise<Result<readonly ConsoleProject[]>>;
  registerPickedProject(): Promise<Result<ConsoleProject | null>>;
  removeProject(id: string): Promise<Result<void>>;
  getHistory(): Promise<Result<ConsoleHistoryEntry[]>>;
  togglePinHistory(id: string): Promise<Result<ConsoleHistoryEntry[]>>;
  clearHistory(): Promise<Result<void>>;
}
