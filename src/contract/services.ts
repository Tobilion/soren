import type { Result } from './result';

export interface StorageService {
  get<T>(key: string): Promise<Result<T | null>>;
  set<T>(key: string, value: T): Promise<Result<void>>;
  remove(key: string): Promise<Result<void>>;
  keys(prefix?: string): Promise<Result<string[]>>;
  clear(prefix?: string): Promise<Result<void>>;
  watchKey?(key: string, onChange: () => void): () => void;
  claimOnce?(claimKey: string, ttlMs?: number): boolean;
}

export interface NetworkPulseSample {
  latencyMs: number;
  downMbps: number;
  status: 'active' | 'degraded' | 'offline';
  timestamp: number;
}

export interface NetworkPulseService {
  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void;
  getLatest(): Promise<Result<NetworkPulseSample>>;
}

export type SearchGroup = 'app' | 'scene' | 'command' | 'note' | 'card' | 'reminder' | 'tool';

export interface SearchDoc {
  id: string;
  group: SearchGroup;
  title: string;
  subtitle?: string;
  keywords?: string[];
  body?: string;
  meta?: string;
  icon?: string;
  onOpen?: () => void | Promise<void>;
}

export interface SearchProvider {
  id: string;
  group: SearchGroup;
  index(): AsyncIterable<SearchDoc>;
}

export type CommandRiskLevel = 'low' | 'medium' | 'high' | 'blocked';

export interface CommandPlan {
  id: string;
  rawCommand: string;
  project: string;
  resolvedCommand: string;
  risk: CommandRiskLevel;
  reason: string;
  summary: string;
  steps: string[];
}

export interface CommandOutputLine {
  stream: 'stdout' | 'stderr' | 'info';
  text: string;
}

export interface CommandExecutionOutput {
  planId: string;
  lines: CommandOutputLine[];
  exitCode: number;
}

export interface CommandService {
  interpret(input: string): Promise<Result<CommandPlan>>;
  execute(
    plan: CommandPlan,
    onLine?: (line: CommandOutputLine) => void,
  ): Promise<Result<CommandExecutionOutput>>;
}

export interface AiService {
  id: string;
  name: string;
  ask(prompt: string): Promise<Result<string>>;
}

export interface HomeSuggestion {
  id: string;
  label: string;
  kind: 'skill' | 'app' | 'scene' | 'command';
  queryOrTarget: string;
}

export interface HomeSuggestionProvider {
  id: string;
  getSuggestions(): Promise<HomeSuggestion[]>;
}

export interface QuickNoteItem {
  id: string;
  title: string;
  createdAt: number;
}

export interface NotesQuickService {
  createQuickNote(text: string): Promise<Result<QuickNoteItem>>;
  listQuickNotes(): Promise<Result<QuickNoteItem[]>>;
}
