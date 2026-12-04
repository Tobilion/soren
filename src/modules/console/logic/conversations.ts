// Phase 8h — conversation persistence through the existing StorageService.
// Storage is capped so a long-running chat cannot grow without bound.

import {
  err,
  ok,
  type CommandOutputLine,
  type Result,
  type StorageService,
} from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import type { ConsoleCommandPlan } from '@/core/commandMatcher';
import type {
  ConsoleChatMessage,
  ConsoleConversation,
  ConsolePlanMessageStatus,
} from './chat';

export const MAX_CONVERSATIONS = 30;
export const MAX_MESSAGES_PER_CONVERSATION = 120;
export const MAX_OUTPUT_LINES_PER_MESSAGE = 400;

const MESSAGE_KINDS = new Set([
  'text',
  'plan',
  'output',
  'result',
  'error',
  'choices',
  'network',
]);
const NETWORK_SKILLS = new Set(['status', 'last_outage', 'outages_today', 'speed_test']);
const NETWORK_STATES = new Set([
  'loading',
  'ready',
  'error',
  'proposed',
  'running',
  'done',
]);
const NETWORK_SAMPLE_STATUSES = new Set(['active', 'degraded', 'offline']);
const SPEED_TEST_STATUSES = new Set(['complete', 'partial', 'failed']);
const PLAN_STATUSES = new Set<ConsolePlanMessageStatus>([
  'proposed',
  'running',
  'done',
  'failed',
  'canceled',
  'dismissed',
]);
const RISK_LEVELS = new Set(['low', 'medium', 'high', 'blocked']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function finite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizePlan(value: unknown): ConsoleCommandPlan | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.resolvedCommand !== 'string') return null;
  if (typeof value.project !== 'string' || typeof value.cwd !== 'string') return null;
  if (typeof value.risk !== 'string' || !RISK_LEVELS.has(value.risk)) return null;
  const safety = isRecord(value.safety) ? value.safety : {};
  const steps = Array.isArray(value.steps)
    ? value.steps.filter((step): step is string => typeof step === 'string')
    : [];
  return {
    id: value.id,
    rawCommand: text(value.rawCommand),
    project: value.project,
    resolvedCommand: value.resolvedCommand,
    cwd: value.cwd,
    risk: value.risk as ConsoleCommandPlan['risk'],
    reason: text(value.reason),
    summary: text(value.summary),
    steps,
    explanation: text(value.explanation),
    intent: text(value.intent, 'raw_command') as ConsoleCommandPlan['intent'],
    longRunning: Boolean(value.longRunning),
    safety: {
      level: (text(safety.level, value.risk) as ConsoleCommandPlan['safety']['level']) ?? 'low',
      reason: text(safety.reason),
      requiresCheckpoint: Boolean(safety.requiresCheckpoint),
      matchedRule: text(safety.matchedRule),
    },
    fuzzyCorrectedFrom:
      typeof value.fuzzyCorrectedFrom === 'string' ? value.fuzzyCorrectedFrom : undefined,
  };
}

function normalizeMessage(value: unknown): ConsoleChatMessage | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.kind !== 'string') return null;
  if (value.role !== 'user' && value.role !== 'assistant') return null;
  if (!MESSAGE_KINDS.has(value.kind)) return null;
  const base = { id: value.id, createdAt: finite(value.createdAt) };

  if (value.kind === 'text') {
    if (typeof value.text !== 'string') return null;
    if (value.role === 'user') {
      return { ...base, role: 'user', kind: 'text', text: value.text };
    }
    const tone =
      value.tone === 'warn' || value.tone === 'danger' || value.tone === 'info'
        ? value.tone
        : undefined;
    return { ...base, role: 'assistant', kind: 'text', text: value.text, tone };
  }

  if (value.kind === 'plan') {
    const plan = normalizePlan(value.plan);
    if (!plan) return null;
    const status =
      typeof value.status === 'string' && PLAN_STATUSES.has(value.status as ConsolePlanMessageStatus)
        ? (value.status as ConsolePlanMessageStatus)
        : 'proposed';
    return { ...base, role: 'assistant', kind: 'plan', plan, status };
  }

  if (value.kind === 'output') {
    if (typeof value.command !== 'string' || typeof value.planId !== 'string') return null;
    const rawLines = Array.isArray(value.lines) ? value.lines : [];
    const lines = rawLines
      .filter(isRecord)
      .map((line): CommandOutputLine => ({
        stream:
          line.stream === 'stderr' || line.stream === 'info' ? line.stream : 'stdout',
        text: text(line.text),
      }))
      .slice(-MAX_OUTPUT_LINES_PER_MESSAGE);
    return {
      ...base,
      role: 'assistant',
      kind: 'output',
      planId: value.planId,
      command: value.command,
      cwd: text(value.cwd),
      lines,
      running: Boolean(value.running),
      exitCode: typeof value.exitCode === 'number' ? value.exitCode : null,
      startedAt: finite(value.startedAt, base.createdAt),
      stopped: Boolean(value.stopped),
    };
  }

  if (value.kind === 'result') {
    if (typeof value.command !== 'string' || typeof value.planId !== 'string') return null;
    return {
      ...base,
      role: 'assistant',
      kind: 'result',
      planId: value.planId,
      command: value.command,
      exitCode: finite(value.exitCode),
      durationMs: Math.max(0, finite(value.durationMs)),
      lineCount: Math.max(0, Math.round(finite(value.lineCount))),
      stopped: Boolean(value.stopped),
    };
  }

  if (value.kind === 'error') {
    if (typeof value.message !== 'string') return null;
    return {
      ...base,
      role: 'assistant',
      kind: 'error',
      message: value.message,
      detail: typeof value.detail === 'string' ? value.detail : undefined,
      exitCode:
        typeof value.exitCode === 'number' || value.exitCode === null
          ? value.exitCode
          : undefined,
      plan: normalizePlan(value.plan) ?? undefined,
      planMessageId:
        typeof value.planMessageId === 'string' ? value.planMessageId : undefined,
      subfolders: Array.isArray(value.subfolders)
        ? value.subfolders.filter((folder): folder is string => typeof folder === 'string')
        : undefined,
    };
  }

  if (value.kind === 'network') {
    if (typeof value.skill !== 'string' || !NETWORK_SKILLS.has(value.skill)) return null;
    if (typeof value.state !== 'string' || !NETWORK_STATES.has(value.state)) return null;
    const status = isRecord(value.status) &&
      typeof value.status.latencyMs === 'number' &&
      typeof value.status.downMbps === 'number' &&
      typeof value.status.timestamp === 'number' &&
      typeof value.status.status === 'string' &&
      NETWORK_SAMPLE_STATUSES.has(value.status.status)
      ? {
          latencyMs: value.status.latencyMs,
          downMbps: value.status.downMbps,
          status: value.status.status as 'active' | 'degraded' | 'offline',
          timestamp: value.status.timestamp,
          engine: text(value.status.engine, 'NetPulse'),
        }
      : undefined;
    const outages = Array.isArray(value.outages)
      ? value.outages
          .filter(isRecord)
          .filter((outage) => typeof outage.id === 'string')
          .map((outage) => ({
            id: outage.id as string,
            startMs: finite(outage.startMs),
            endMs: typeof outage.endMs === 'number' ? outage.endMs : null,
            durationMs: Math.max(0, finite(outage.durationMs)),
            targetsFailed: Array.isArray(outage.targetsFailed)
              ? outage.targetsFailed.filter(
                  (target): target is string => typeof target === 'string',
                )
              : [],
          }))
      : undefined;
    const rawSpeedTest = isRecord(value.speedTest) ? value.speedTest : null;
    const progress =
      rawSpeedTest && isRecord(rawSpeedTest.progress)
        ? {
            phase: text(rawSpeedTest.progress.phase, 'latency'),
            percent: finite(rawSpeedTest.progress.percent),
            currentMbps: finite(rawSpeedTest.progress.currentMbps),
          }
        : undefined;
    const rawResult =
      rawSpeedTest && isRecord(rawSpeedTest.result) ? rawSpeedTest.result : null;
    const result =
      rawResult &&
      typeof rawResult.status === 'string' &&
      SPEED_TEST_STATUSES.has(rawResult.status)
        ? {
            status: rawResult.status as 'complete' | 'partial' | 'failed',
            downMbps:
              typeof rawResult.downMbps === 'number' ? rawResult.downMbps : null,
            upMbps: typeof rawResult.upMbps === 'number' ? rawResult.upMbps : null,
            latencyMs:
              typeof rawResult.latencyMs === 'number' ? rawResult.latencyMs : null,
            jitterMs:
              typeof rawResult.jitterMs === 'number' ? rawResult.jitterMs : null,
            lossPct: typeof rawResult.lossPct === 'number' ? rawResult.lossPct : null,
            timestamp: finite(rawResult.timestamp),
            engine: text(rawResult.engine, 'NetPulse'),
            errorMessage:
              typeof rawResult.errorMessage === 'string'
                ? rawResult.errorMessage
                : undefined,
          }
        : undefined;
    return {
      ...base,
      role: 'assistant',
      kind: 'network',
      skill: value.skill as 'status' | 'last_outage' | 'outages_today' | 'speed_test',
      state: value.state as
        | 'loading'
        | 'ready'
        | 'error'
        | 'proposed'
        | 'running'
        | 'done',
      error: typeof value.error === 'string' ? value.error : undefined,
      status,
      outages,
      speedTest:
        progress || result
          ? {
              progress,
              result,
            }
          : undefined,
    };
  }

  if (value.kind === 'choices') {
    if (typeof value.text !== 'string') return null;
    const options = Array.isArray(value.options)
      ? value.options
          .filter(isRecord)
          .filter(
            (option) =>
              typeof option.id === 'string' &&
              typeof option.label === 'string' &&
              (option.kind === 'project' || option.kind === 'suggestion'),
          )
          .map((option) => ({
            id: option.id as string,
            label: option.label as string,
            kind: option.kind as 'project' | 'suggestion',
          }))
      : [];
    return {
      ...base,
      role: 'assistant',
      kind: 'choices',
      text: value.text,
      rawInput: typeof value.rawInput === 'string' ? value.rawInput : undefined,
      options,
    };
  }

  return null;
}

function normalizeConversation(value: unknown): ConsoleConversation | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.title !== 'string') return null;
  const createdAt = finite(value.createdAt);
  const messages = Array.isArray(value.messages)
    ? value.messages
        .map(normalizeMessage)
        .filter((message): message is ConsoleChatMessage => message !== null)
        .slice(-MAX_MESSAGES_PER_CONVERSATION)
    : [];
  return {
    id: value.id,
    title: value.title.slice(0, 80) || 'New conversation',
    createdAt,
    updatedAt: finite(value.updatedAt, createdAt),
    messages,
  };
}

export function pruneConversations(
  conversations: readonly ConsoleConversation[],
): ConsoleConversation[] {
  return [...conversations]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CONVERSATIONS)
    .map((conversation) => ({
      ...conversation,
      messages: conversation.messages.slice(-MAX_MESSAGES_PER_CONVERSATION).map((message) =>
        message.kind === 'output'
          ? { ...message, lines: message.lines.slice(-MAX_OUTPUT_LINES_PER_MESSAGE) }
          : message,
      ),
    }));
}

export async function loadConversations(
  storage: StorageService,
): Promise<Result<ConsoleConversation[]>> {
  const res = await storage.get<unknown>(STORAGE_KEYS.CONSOLE_CONVERSATIONS);
  if (!res.ok) return err(res.error);
  if (res.value === null) return ok([]);
  if (!Array.isArray(res.value)) {
    return err({
      code: 'INVALID',
      message: 'Saved Console conversations are not a list. Clear them to continue.',
      retryable: false,
    });
  }
  const conversations = res.value
    .map(normalizeConversation)
    .filter((conversation): conversation is ConsoleConversation => conversation !== null);
  return ok(pruneConversations(conversations));
}

export async function saveConversations(
  storage: StorageService,
  conversations: readonly ConsoleConversation[],
): Promise<Result<void>> {
  return storage.set(STORAGE_KEYS.CONSOLE_CONVERSATIONS, pruneConversations(conversations));
}
