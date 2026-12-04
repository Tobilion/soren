// Phase 8h — conversation persistence, retention caps and chat message helpers.

import { describe, expect, it } from 'vitest';
import { err, ok, type Result, type StorageService } from '@/contract';
import type { ConsoleCommandPlan } from '@/core/commandMatcher';
import { STORAGE_KEYS } from '@/core/storage';
import {
  appendChatMessage,
  createChoicesMessage,
  createConversation,
  createErrorMessage,
  createNetworkMessage,
  createOutputMessage,
  createPlanMessage,
  createResultMessage,
  createTextMessage,
  deriveConversationTitle,
  findConversationWithMessage,
  formatDuration,
  removeConversation,
  renameConversation,
  updateChatMessage,
  upsertConversation,
  type ConsoleConversation,
} from '../logic/chat';
import {
  loadConversations,
  MAX_CONVERSATIONS,
  MAX_MESSAGES_PER_CONVERSATION,
  MAX_OUTPUT_LINES_PER_MESSAGE,
  pruneConversations,
  saveConversations,
} from '../logic/conversations';

class MemoryStorage implements StorageService {
  readonly data = new Map<string, unknown>();

  async get<T>(key: string): Promise<Result<T | null>> {
    return ok((this.data.get(key) as T | undefined) ?? null);
  }

  async set<T>(key: string, value: T): Promise<Result<void>> {
    this.data.set(key, value);
    return ok(undefined);
  }

  async remove(key: string): Promise<Result<void>> {
    this.data.delete(key);
    return ok(undefined);
  }

  async keys(prefix = ''): Promise<Result<string[]>> {
    return ok([...this.data.keys()].filter((key) => key.startsWith(prefix)));
  }

  async clear(prefix = ''): Promise<Result<void>> {
    for (const key of [...this.data.keys()]) {
      if (key.startsWith(prefix)) this.data.delete(key);
    }
    return ok(undefined);
  }
}

class FailingReadStorage extends MemoryStorage {
  override async get<T>(): Promise<Result<T | null>> {
    return err({ code: 'DENIED', message: 'Permission denied.', retryable: false });
  }
}

const PLAN: ConsoleCommandPlan = {
  id: 'plan-1',
  rawCommand: 'run the site',
  project: 'oja',
  resolvedCommand: 'npm run dev',
  risk: 'low',
  reason: 'Known project script.',
  summary: 'Run the dev server',
  steps: ['npm run dev'],
  intent: 'dev_server',
  longRunning: true,
  safety: {
    level: 'low',
    reason: 'Read-only project script.',
    requiresCheckpoint: false,
    matchedRule: 'dev-server',
  },
  explanation: 'Starts the Oja dev server.',
  cwd: 'C:/Projects/oja',
};

function conversationAt(now: number, title = 'Conversation'): ConsoleConversation {
  return { ...createConversation(now), id: `chat-${now}`, title };
}

describe('Console conversation persistence (Phase 8h)', () => {
  it('returns an empty list when nothing has been saved', async () => {
    const res = await loadConversations(new MemoryStorage());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value).toEqual([]);
  });

  it('round-trips every message kind through save and load', async () => {
    const storage = new MemoryStorage();
    let conversation = createConversation(1_000);
    conversation = appendChatMessage(
      conversation,
      createTextMessage('user', 'run the site', undefined, 1_001),
    );
    conversation = appendChatMessage(conversation, createPlanMessage(PLAN, 1_002));
    conversation = appendChatMessage(conversation, createOutputMessage(PLAN, 1_003));
    conversation = appendChatMessage(
      conversation,
      createResultMessage({
        planId: PLAN.id,
        command: PLAN.resolvedCommand,
        exitCode: 0,
        durationMs: 1_200,
        lineCount: 3,
        stopped: false,
        now: 1_004,
      }),
    );
    conversation = appendChatMessage(
      conversation,
      createErrorMessage({ message: 'Preflight failed.', now: 1_005 }),
    );
    conversation = appendChatMessage(
      conversation,
      createChoicesMessage({
        text: 'Which project?',
        rawInput: 'run tests',
        options: [{ id: 'oja', label: 'Oja (oja)', kind: 'project' }],
        now: 1_006,
      }),
    );
    conversation = appendChatMessage(conversation, {
      ...createNetworkMessage('speed_test', 'done', 1_007),
      speedTest: {
        result: {
          status: 'complete',
          downMbps: 88.2,
          upMbps: 21.4,
          latencyMs: 38,
          jitterMs: 3,
          lossPct: 0.2,
          timestamp: 1_007,
          engine: 'NetPulse',
        },
      },
    });

    expect((await saveConversations(storage, [conversation])).ok).toBe(true);
    const loaded = await loadConversations(storage);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    expect(loaded.value).toHaveLength(1);
    expect(loaded.value[0]!.id).toBe(conversation.id);
    expect(loaded.value[0]!.messages.map((message) => message.kind)).toEqual([
      'text',
      'plan',
      'output',
      'result',
      'error',
      'choices',
      'network',
    ]);
    const plan = loaded.value[0]!.messages.find((message) => message.kind === 'plan');
    expect(plan && plan.kind === 'plan' ? plan.plan.cwd : null).toBe('C:/Projects/oja');
    const network = loaded.value[0]!.messages.find((message) => message.kind === 'network');
    expect(
      network && network.kind === 'network' ? network.speedTest?.result?.downMbps : null,
    ).toBe(88.2);
  });

  it('titles a conversation from its first user message only', () => {
    let conversation = createConversation(1_000);
    conversation = appendChatMessage(
      conversation,
      createTextMessage('user', '  run   the site  ', undefined, 1_001),
    );
    conversation = appendChatMessage(
      conversation,
      createTextMessage('user', 'and then build', undefined, 1_002),
    );
    expect(conversation.title).toBe('run the site');
  });

  it('derives short titles and truncates long ones', () => {
    expect(deriveConversationTitle('   ')).toBe('New conversation');
    expect(deriveConversationTitle('build oja')).toBe('build oja');
    const long = 'a'.repeat(120);
    const title = deriveConversationTitle(long);
    expect(title).toHaveLength(56);
    expect(title.endsWith('…')).toBe(true);
  });

  it('updates messages without changing other messages', () => {
    let conversation = createConversation(1_000);
    const first = createTextMessage('user', 'run tests', undefined, 1_001);
    conversation = appendChatMessage(conversation, first);
    conversation = updateChatMessage(conversation, first.id, (message) =>
      message.kind === 'text' ? { ...message, text: 'run unit tests' } : message,
    );
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0]!.kind === 'text' && conversation.messages[0]!.text).toBe(
      'run unit tests',
    );
  });

  it('caps conversations to the most recently updated entries', () => {
    const conversations = Array.from({ length: MAX_CONVERSATIONS + 5 }, (_, index) =>
      conversationAt(index + 1),
    );
    const pruned = pruneConversations(conversations);
    expect(pruned).toHaveLength(MAX_CONVERSATIONS);
    expect(pruned[0]!.id).toBe(`chat-${MAX_CONVERSATIONS + 5}`);
    expect(pruned.at(-1)!.id).toBe(`chat-6`);
  });

  it('caps messages per conversation and output lines per message', () => {
    const conversation = conversationAt(1);
    conversation.messages = Array.from({ length: MAX_MESSAGES_PER_CONVERSATION + 10 }, (_, index) =>
      createTextMessage('user', `message ${index}`, undefined, index + 1),
    );
    const output = createOutputMessage(PLAN, 500);
    output.lines = Array.from({ length: MAX_OUTPUT_LINES_PER_MESSAGE + 25 }, (_, index) => ({
      stream: 'stdout' as const,
      text: `line ${index}`,
    }));
    conversation.messages.push(output);

    const [pruned] = pruneConversations([conversation]);
    expect(pruned!.messages).toHaveLength(MAX_MESSAGES_PER_CONVERSATION);
    expect(pruned!.messages.at(-1)!.kind).toBe('output');
    const last = pruned!.messages.at(-1);
    expect(last && last.kind === 'output' ? last.lines.length : 0).toBe(
      MAX_OUTPUT_LINES_PER_MESSAGE,
    );
  });

  it('rejects a non-list payload with a clear message', async () => {
    const storage = new MemoryStorage();
    await storage.set(STORAGE_KEYS.CONSOLE_CONVERSATIONS, { not: 'a list' });
    const res = await loadConversations(storage);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('INVALID');
    expect(res.error.message).toContain('not a list');
  });

  it('drops malformed entries but keeps valid conversations', async () => {
    const storage = new MemoryStorage();
    const valid = conversationAt(10);
    await storage.set(STORAGE_KEYS.CONSOLE_CONVERSATIONS, [
      { id: 42, title: 'bad' },
      { id: 'chat-bad', title: 42 },
      {
        id: 'chat-mixed',
        title: 'Mixed',
        messages: [
          { id: 'msg-bad', kind: 'unknown', role: 'assistant' },
          createTextMessage('user', 'kept', undefined, 11),
        ],
      },
      valid,
    ]);
    const res = await loadConversations(storage);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value).toHaveLength(2);
    expect(res.value.map((conversation) => conversation.id)).toEqual([
      valid.id,
      'chat-mixed',
    ]);
    expect(res.value[1]!.messages).toHaveLength(1);
  });

  it('propagates storage read errors', async () => {
    const res = await loadConversations(new FailingReadStorage());
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe('DENIED');
  });

  it('renames, removes, upserts and finds conversations', () => {
    const a = conversationAt(1, 'First');
    const b = conversationAt(2, 'Second');
    const renamed = renameConversation([a, b], a.id, '  Renamed   chat  ');
    expect(renamed.find((conversation) => conversation.id === a.id)!.title).toBe('Renamed chat');
    expect(renameConversation([a], a.id, '   ')[0]!.title).toBe('First');

    expect(removeConversation([a, b], a.id).map((conversation) => conversation.id)).toEqual([b.id]);

    const bumped = { ...a, updatedAt: 50 };
    const upserted = upsertConversation([a, b], bumped);
    expect(upserted[0]!.id).toBe(a.id);
    expect(upserted).toHaveLength(2);

    const message = createTextMessage('user', 'hello', undefined, 3);
    const withMessage = appendChatMessage(a, message);
    expect(findConversationWithMessage([withMessage, b], message.id)?.id).toBe(a.id);
    expect(findConversationWithMessage([a, b], 'missing')).toBeNull();
  });

  it('formats durations for the result summary', () => {
    expect(formatDuration(450)).toBe('450ms');
    expect(formatDuration(1_500)).toBe('1.5s');
    expect(formatDuration(12_000)).toBe('12s');
    expect(formatDuration(65_000)).toBe('1m 5s');
    expect(formatDuration(-1)).toBe('0s');
  });
});
