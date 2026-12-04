// Phase 8h — chat message and conversation shapes for the Console app.
// Messages stay plain data so the whole thread can be persisted through the
// existing StorageService without storing renderer state or callbacks.

import type { CommandOutputLine } from '@/contract';
import type { ConsoleCommandPlan } from '@/core/commandMatcher';

export const DEFAULT_CONVERSATION_TITLE = 'New conversation';

export type ConsoleChatMessageKind =
  | 'text'
  | 'plan'
  | 'output'
  | 'result'
  | 'error'
  | 'choices'
  | 'network';
export type ConsolePlanMessageStatus =
  | 'proposed'
  | 'running'
  | 'done'
  | 'failed'
  | 'canceled'
  | 'dismissed';

interface ConsoleChatMessageBase {
  id: string;
  createdAt: number;
}

export interface ConsoleUserTextMessage extends ConsoleChatMessageBase {
  role: 'user';
  kind: 'text';
  text: string;
}

export interface ConsoleAssistantTextMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'text';
  text: string;
  tone?: 'info' | 'warn' | 'danger';
}

export interface ConsolePlanMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'plan';
  plan: ConsoleCommandPlan;
  status: ConsolePlanMessageStatus;
}

export interface ConsoleOutputMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'output';
  planId: string;
  command: string;
  cwd: string;
  lines: CommandOutputLine[];
  running: boolean;
  exitCode: number | null;
  startedAt: number;
  stopped?: boolean;
}

export interface ConsoleResultMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'result';
  planId: string;
  command: string;
  exitCode: number;
  durationMs: number;
  lineCount: number;
  stopped: boolean;
}

export interface ConsoleErrorMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'error';
  message: string;
  detail?: string;
  exitCode?: number | null;
  plan?: ConsoleCommandPlan;
  planMessageId?: string;
  subfolders?: string[];
}

export interface ConsoleChoiceOption {
  id: string;
  label: string;
  kind: 'project' | 'suggestion';
}

export interface ConsoleChoicesMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'choices';
  text: string;
  rawInput?: string;
  options: ConsoleChoiceOption[];
}

export type ConsoleNetworkSkill = 'status' | 'last_outage' | 'outages_today' | 'speed_test';

export interface ConsoleNetworkStatusResult {
  latencyMs: number;
  downMbps: number;
  status: 'active' | 'degraded' | 'offline';
  timestamp: number;
  engine: string;
}

export interface ConsoleNetworkOutageSummary {
  id: string;
  startMs: number;
  endMs: number | null;
  durationMs: number;
  targetsFailed: string[];
}

export interface ConsoleNetworkSpeedTestResult {
  status: 'complete' | 'partial' | 'failed';
  downMbps: number | null;
  upMbps: number | null;
  latencyMs: number | null;
  jitterMs: number | null;
  lossPct: number | null;
  timestamp: number;
  engine: string;
  errorMessage?: string;
}

export interface ConsoleNetworkSpeedTestState {
  progress?: { phase: string; percent: number; currentMbps: number };
  result?: ConsoleNetworkSpeedTestResult;
}

export interface ConsoleNetworkMessage extends ConsoleChatMessageBase {
  role: 'assistant';
  kind: 'network';
  skill: ConsoleNetworkSkill;
  state: 'loading' | 'ready' | 'error' | 'proposed' | 'running' | 'done';
  error?: string;
  status?: ConsoleNetworkStatusResult;
  outages?: ConsoleNetworkOutageSummary[];
  speedTest?: ConsoleNetworkSpeedTestState;
}

export type ConsoleChatMessage =
  | ConsoleUserTextMessage
  | ConsoleAssistantTextMessage
  | ConsolePlanMessage
  | ConsoleOutputMessage
  | ConsoleResultMessage
  | ConsoleErrorMessage
  | ConsoleChoicesMessage
  | ConsoleNetworkMessage;

export interface ConsoleConversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ConsoleChatMessage[];
}

export function newChatId(prefix: string, now = Date.now()): string {
  return `${prefix}-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function deriveConversationTitle(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return DEFAULT_CONVERSATION_TITLE;
  return normalized.length > 56 ? `${normalized.slice(0, 55)}…` : normalized;
}

export function createConversation(now = Date.now()): ConsoleConversation {
  return {
    id: newChatId('chat', now),
    title: DEFAULT_CONVERSATION_TITLE,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function appendChatMessage(
  conversation: ConsoleConversation,
  message: ConsoleChatMessage,
): ConsoleConversation {
  const shouldTitle =
    conversation.title === DEFAULT_CONVERSATION_TITLE &&
    message.role === 'user' &&
    message.kind === 'text';
  return {
    ...conversation,
    title: shouldTitle ? deriveConversationTitle(message.text) : conversation.title,
    updatedAt: message.createdAt,
    messages: [...conversation.messages, message],
  };
}

export function updateChatMessage(
  conversation: ConsoleConversation,
  messageId: string,
  updater: (message: ConsoleChatMessage) => ConsoleChatMessage,
): ConsoleConversation {
  return {
    ...conversation,
    updatedAt: Date.now(),
    messages: conversation.messages.map((message) =>
      message.id === messageId ? updater(message) : message,
    ),
  };
}

export function upsertConversation(
  conversations: readonly ConsoleConversation[],
  next: ConsoleConversation,
): ConsoleConversation[] {
  return [next, ...conversations.filter((conversation) => conversation.id !== next.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
}

export function renameConversation(
  conversations: readonly ConsoleConversation[],
  id: string,
  title: string,
): ConsoleConversation[] {
  const normalized = title.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!normalized) return [...conversations];
  return conversations.map((conversation) =>
    conversation.id === id
      ? { ...conversation, title: normalized, updatedAt: Date.now() }
      : conversation,
  );
}

export function removeConversation(
  conversations: readonly ConsoleConversation[],
  id: string,
): ConsoleConversation[] {
  return conversations.filter((conversation) => conversation.id !== id);
}

export function findConversationWithMessage(
  conversations: readonly ConsoleConversation[],
  messageId: string,
): ConsoleConversation | null {
  return (
    conversations.find((conversation) =>
      conversation.messages.some((message) => message.id === messageId),
    ) ?? null
  );
}

export function createTextMessage(
  role: 'user' | 'assistant',
  text: string,
  tone?: 'info' | 'warn' | 'danger',
  now = Date.now(),
): ConsoleChatMessage {
  const base = { id: newChatId('msg', now), createdAt: now };
  return role === 'user'
    ? { ...base, role: 'user', kind: 'text', text }
    : { ...base, role: 'assistant', kind: 'text', text, tone };
}

export function createPlanMessage(
  plan: ConsoleCommandPlan,
  now = Date.now(),
): ConsolePlanMessage {
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'plan',
    plan,
    status: 'proposed',
  };
}

export function createOutputMessage(
  plan: ConsoleCommandPlan,
  now = Date.now(),
): ConsoleOutputMessage {
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'output',
    planId: plan.id,
    command: plan.resolvedCommand,
    cwd: plan.cwd,
    lines: [],
    running: true,
    exitCode: null,
    startedAt: now,
  };
}

export function createResultMessage(params: {
  planId: string;
  command: string;
  exitCode: number;
  durationMs: number;
  lineCount: number;
  stopped: boolean;
  now?: number;
}): ConsoleResultMessage {
  const now = params.now ?? Date.now();
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'result',
    planId: params.planId,
    command: params.command,
    exitCode: params.exitCode,
    durationMs: params.durationMs,
    lineCount: params.lineCount,
    stopped: params.stopped,
  };
}

export function createErrorMessage(params: {
  message: string;
  detail?: string;
  exitCode?: number | null;
  plan?: ConsoleCommandPlan;
  planMessageId?: string;
  subfolders?: string[];
  now?: number;
}): ConsoleErrorMessage {
  const now = params.now ?? Date.now();
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'error',
    message: params.message,
    detail: params.detail,
    exitCode: params.exitCode,
    plan: params.plan,
    planMessageId: params.planMessageId,
    subfolders: params.subfolders,
  };
}

export function createChoicesMessage(params: {
  text: string;
  rawInput?: string;
  options: ConsoleChoiceOption[];
  now?: number;
}): ConsoleChoicesMessage {
  const now = params.now ?? Date.now();
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'choices',
    text: params.text,
    rawInput: params.rawInput,
    options: params.options,
  };
}

export function createNetworkMessage(
  skill: ConsoleNetworkSkill,
  state: ConsoleNetworkMessage['state'],
  now = Date.now(),
): ConsoleNetworkMessage {
  return {
    id: newChatId('msg', now),
    createdAt: now,
    role: 'assistant',
    kind: 'network',
    skill,
    state,
  };
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  return `${minutes}m ${remainder}s`;
}
