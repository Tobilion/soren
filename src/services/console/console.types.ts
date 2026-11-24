import type {
  CommandExecutionOutput,
  CommandOutputLine,
  CommandRiskLevel,
  Result,
} from '@/contract';
import type {
  ConsoleCommandPlan,
  ConsoleIntent,
  ConsoleInterpretation,
} from '@/core/commandMatcher';
import type { MockProjectEntry } from '@/services/projects/projects.mock';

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
  | { type: 'error'; message: string };

export interface ConsoleRunHandle {
  cancel: () => void;
  done: Promise<Result<CommandExecutionOutput>>;
}

export interface ConsoleService {
  interpret(text: string): Promise<Result<ConsoleInterpretation>>;
  run(plan: ConsoleCommandPlan, onEvent?: (ev: ConsoleRunEvent) => void): ConsoleRunHandle;
  createCheckpoint(project: string): Promise<Result<ConsoleCheckpoint>>;
  getProjects(): readonly MockProjectEntry[];
  getHistory(): Promise<Result<ConsoleHistoryEntry[]>>;
  togglePinHistory(id: string): Promise<Result<ConsoleHistoryEntry[]>>;
  clearHistory(): Promise<Result<void>>;
}
