// Phase 8h — deterministic interpretation and command runs for the chat.
// The hook never executes anything until the plan card's Run callback fires.

import React from 'react';
import type { ConsoleCommandPlan, ConsoleInterpretation } from '@/core/commandMatcher';
import { getServices } from '@/services';
import type { ConsoleRunHandle } from '@/services/console/console.types';
import { setActiveConsoleRun } from './consoleRuntime';
import {
  appendChatMessage,
  createChoicesMessage,
  createErrorMessage,
  createOutputMessage,
  createPlanMessage,
  createResultMessage,
  createTextMessage,
  findConversationWithMessage,
  updateChatMessage,
  type ConsoleChatMessage,
  type ConsoleConversation,
} from './logic/chat';

const LIVE_LINE_CAP = 2_000;

export interface UseConsoleRunsOptions {
  conversationsRef: React.MutableRefObject<ConsoleConversation[]>;
  appendMessage: (conversationId: string, message: ConsoleChatMessage) => void;
  mutateConversation: (
    conversationId: string,
    updater: (conversation: ConsoleConversation) => ConsoleConversation,
  ) => void;
  onRunFinished: () => void;
}

export interface ConsoleRunsState {
  interpreting: boolean;
  runningPlanId: string | null;
  send: (conversationId: string, text: string) => Promise<void>;
  runPlan: (conversationId: string, planMessageId: string, plan: ConsoleCommandPlan) => Promise<void>;
  runSubfolder: (
    conversationId: string,
    planMessageId: string | undefined,
    plan: ConsoleCommandPlan,
    subfolder: string,
  ) => void;
  stop: () => void;
  cancelPlan: (messageId: string) => void;
  clearOutput: (messageId: string) => void;
}

function joinSubfolder(base: string, child: string): string {
  const separator = base.includes('\\') ? '\\' : '/';
  return `${base.replace(/[\\/]+$/, '')}${separator}${child}`;
}

export function useConsoleRuns(options: UseConsoleRunsOptions): ConsoleRunsState {
  const { conversationsRef, appendMessage, mutateConversation, onRunFinished } = options;
  const [interpreting, setInterpreting] = React.useState(false);
  const [runningPlanId, setRunningPlanId] = React.useState<string | null>(null);
  const activeRunRef = React.useRef<ConsoleRunHandle | null>(null);
  const stoppedRef = React.useRef(false);

  React.useEffect(() => {
    return () => {
      activeRunRef.current?.cancel();
      activeRunRef.current = null;
      setActiveConsoleRun(null);
    };
  }, []);

  const appendError = React.useCallback(
    (conversationId: string, params: Parameters<typeof createErrorMessage>[0]) => {
      appendMessage(conversationId, createErrorMessage(params));
    },
    [appendMessage],
  );

  const interpretInConversation = React.useCallback(
    async (text: string, conversationId: string) => {
      setInterpreting(true);
      const result = await getServices().console.interpret(text);
      setInterpreting(false);
      if (!result.ok) {
        appendError(conversationId, { message: result.error.message });
        return;
      }
      const interpretation: ConsoleInterpretation = result.value;
      if (interpretation.status === 'matched') {
        appendMessage(conversationId, createPlanMessage(interpretation.plan));
        return;
      }
      if (interpretation.status === 'ambiguous') {
        appendMessage(
          conversationId,
          createChoicesMessage({
            text: interpretation.question,
            rawInput: interpretation.rawInput,
            options: interpretation.candidates.map((candidate) => ({
              id: candidate.id,
              label: `${candidate.name} (${candidate.id})`,
              kind: 'project',
            })),
          }),
        );
        return;
      }
      appendMessage(
        conversationId,
        createChoicesMessage({
          text: interpretation.message,
          rawInput: interpretation.rawInput,
          options: interpretation.suggestions.map((suggestion) => ({
            id: suggestion,
            label: suggestion,
            kind: 'suggestion',
          })),
        }),
      );
    },
    [appendError, appendMessage],
  );

  const startRun = React.useCallback(
    (conversationId: string, planMessageId: string, plan: ConsoleCommandPlan) => {
      const startedAt = Date.now();
      const output = createOutputMessage(plan, startedAt);
      stoppedRef.current = false;
      mutateConversation(conversationId, (conversation) => {
        const withStatus = updateChatMessage(conversation, planMessageId, (message) =>
          message.kind === 'plan' ? { ...message, status: 'running' } : message,
        );
        return appendChatMessage(withStatus, output);
      });

      let errorExitCode: number | null = null;
      const handle = getServices().console.run(plan, (event) => {
        if (event.type === 'line') {
          mutateConversation(conversationId, (conversation) =>
            updateChatMessage(conversation, output.id, (message) =>
              message.kind === 'output'
                ? {
                    ...message,
                    lines: [...message.lines, event.line].slice(-LIVE_LINE_CAP),
                  }
                : message,
            ),
          );
        } else if (event.type === 'done') {
          mutateConversation(conversationId, (conversation) =>
            updateChatMessage(conversation, output.id, (message) =>
              message.kind === 'output'
                ? { ...message, running: false, exitCode: event.exitCode }
                : message,
            ),
          );
        } else {
          errorExitCode = event.exitCode ?? null;
          mutateConversation(conversationId, (conversation) =>
            updateChatMessage(conversation, output.id, (message) =>
              message.kind === 'output'
                ? {
                    ...message,
                    running: false,
                    exitCode: errorExitCode,
                    stopped: stoppedRef.current,
                  }
                : message,
            ),
          );
        }
      });

      activeRunRef.current = handle;
      setActiveConsoleRun(handle);
      void handle.done.then((result) => {
        if (activeRunRef.current === handle) {
          activeRunRef.current = null;
          setActiveConsoleRun(null);
        }
        setRunningPlanId(null);
        const stopped = stoppedRef.current;
        const conversation = conversationsRef.current.find((item) => item.id === conversationId);
        const outputMessage = conversation?.messages.find(
          (message): message is Extract<ConsoleChatMessage, { kind: 'output' }> =>
            message.id === output.id && message.kind === 'output',
        );

        if (result.ok) {
          const exitCode = result.value.exitCode;
          const isStopped = stopped || exitCode === 130;
          mutateConversation(conversationId, (current) => {
            const withOutput = updateChatMessage(current, output.id, (message) =>
              message.kind === 'output'
                ? { ...message, running: false, exitCode, stopped: isStopped }
                : message,
            );
            const withPlan = updateChatMessage(withOutput, planMessageId, (message) =>
              message.kind === 'plan'
                ? {
                    ...message,
                    status: isStopped ? 'canceled' : exitCode === 0 ? 'done' : 'failed',
                  }
                : message,
            );
            return appendChatMessage(
              withPlan,
              createResultMessage({
                planId: plan.id,
                command: plan.resolvedCommand,
                exitCode,
                durationMs: Date.now() - startedAt,
                lineCount: outputMessage?.lines.length ?? 0,
                stopped: isStopped,
              }),
            );
          });
        } else {
          const exitCode = stopped ? 130 : errorExitCode;
          mutateConversation(conversationId, (current) => {
            const withOutput = updateChatMessage(current, output.id, (message) =>
              message.kind === 'output'
                ? { ...message, running: false, exitCode, stopped }
                : message,
            );
            const withPlan = updateChatMessage(withOutput, planMessageId, (message) =>
              message.kind === 'plan'
                ? { ...message, status: stopped ? 'canceled' : 'failed' }
                : message,
            );
            if (stopped) {
              return appendChatMessage(
                withPlan,
                createResultMessage({
                  planId: plan.id,
                  command: plan.resolvedCommand,
                  exitCode: 130,
                  durationMs: Date.now() - startedAt,
                  lineCount: outputMessage?.lines.length ?? 0,
                  stopped: true,
                }),
              );
            }
            return appendChatMessage(
              withPlan,
              createErrorMessage({
                message: result.error.message,
                exitCode,
                plan,
                planMessageId,
              }),
            );
          });
        }

        stoppedRef.current = false;
        onRunFinished();
      });
    },
    [conversationsRef, mutateConversation, onRunFinished],
  );

  const runPlan = React.useCallback(
    async (conversationId: string, planMessageId: string, plan: ConsoleCommandPlan) => {
      if (runningPlanId) return;
      setRunningPlanId(planMessageId);
      const result = await getServices().console.preflight(plan);
      if (!result.ok) {
        setRunningPlanId(null);
        appendError(conversationId, { message: result.error.message, plan, planMessageId });
        return;
      }
      if (!result.value.ok) {
        setRunningPlanId(null);
        appendError(conversationId, {
          message: result.value.message,
          plan,
          planMessageId,
          subfolders: result.value.subfolders,
        });
        return;
      }
      startRun(conversationId, planMessageId, { ...plan, cwd: result.value.cwd });
    },
    [appendError, runningPlanId, startRun],
  );

  const send = React.useCallback(
    async (conversationId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed || interpreting || runningPlanId) return;
      appendMessage(conversationId, createTextMessage('user', trimmed));
      await interpretInConversation(trimmed, conversationId);
    },
    [appendMessage, interpretInConversation, interpreting, runningPlanId],
  );

  const runSubfolder = React.useCallback(
    (
      conversationId: string,
      planMessageId: string | undefined,
      plan: ConsoleCommandPlan,
      subfolder: string,
    ) => {
      const nextPlan = { ...plan, cwd: joinSubfolder(plan.cwd, subfolder) };
      if (planMessageId) {
        void runPlan(conversationId, planMessageId, nextPlan);
        return;
      }
      const planMessage = createPlanMessage(nextPlan);
      appendMessage(conversationId, planMessage);
      void runPlan(conversationId, planMessage.id, nextPlan);
    },
    [appendMessage, runPlan],
  );

  const stop = React.useCallback(() => {
    stoppedRef.current = true;
    activeRunRef.current?.cancel();
  }, []);

  const cancelPlan = React.useCallback(
    (messageId: string) => {
      const conversation = findConversationWithMessage(conversationsRef.current, messageId);
      if (!conversation) return;
      mutateConversation(conversation.id, (current) =>
        updateChatMessage(current, messageId, (message) =>
          message.kind === 'plan' ? { ...message, status: 'dismissed' } : message,
        ),
      );
    },
    [conversationsRef, mutateConversation],
  );

  const clearOutput = React.useCallback(
    (messageId: string) => {
      const conversation = findConversationWithMessage(conversationsRef.current, messageId);
      if (!conversation) return;
      mutateConversation(conversation.id, (current) =>
        updateChatMessage(current, messageId, (message) =>
          message.kind === 'output' ? { ...message, lines: [], exitCode: null } : message,
        ),
      );
    },
    [conversationsRef, mutateConversation],
  );

  return {
    interpreting,
    runningPlanId,
    send,
    runPlan,
    runSubfolder,
    stop,
    cancelPlan,
    clearOutput,
  };
}
