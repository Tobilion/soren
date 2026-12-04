// Phase 8h — NetPulse skills inside the Console chat. Everything goes through
// the existing NetworkService interface; no NetPulse engine internals are used.

import React from 'react';
import { getServices } from '@/services';
import {
  createNetworkMessage,
  updateChatMessage,
  type ConsoleChatMessage,
  type ConsoleConversation,
  type ConsoleNetworkMessage,
  type ConsoleNetworkSkill,
} from './logic/chat';
import {
  filterOutagesToday,
  latestOutage,
  needsSpeedTestConsent,
  summarizeOutages,
} from './logic/networkSkills';

export interface UseConsoleNetworkSkillsOptions {
  appendMessage: (conversationId: string, message: ConsoleChatMessage) => void;
  mutateConversation: (
    conversationId: string,
    updater: (conversation: ConsoleConversation) => ConsoleConversation,
  ) => void;
}

export interface ConsoleNetworkSkillsState {
  runningSpeedTest: boolean;
  consentOpen: boolean;
  runSkill: (conversationId: string, skill: ConsoleNetworkSkill) => Promise<void>;
  runSpeedTest: (conversationId: string, messageId: string) => Promise<void>;
  approveConsent: () => Promise<void>;
  useFallback: () => void;
  cancelConsent: () => void;
}

interface PendingConsent {
  conversationId: string;
  messageId: string;
}

export function useConsoleNetworkSkills(
  options: UseConsoleNetworkSkillsOptions,
): ConsoleNetworkSkillsState {
  const { appendMessage, mutateConversation } = options;
  const [consentOpen, setConsentOpen] = React.useState(false);
  const [runningSpeedTest, setRunningSpeedTest] = React.useState(false);
  const pendingRef = React.useRef<PendingConsent | null>(null);
  const runningRef = React.useRef(false);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const updateNetworkMessage = React.useCallback(
    (
      conversationId: string,
      messageId: string,
      updater: (message: ConsoleNetworkMessage) => ConsoleNetworkMessage,
    ) => {
      mutateConversation(conversationId, (conversation) =>
        updateChatMessage(conversation, messageId, (message) =>
          message.kind === 'network' ? updater(message) : message,
        ),
      );
    },
    [mutateConversation],
  );

  const executeSpeedTest = React.useCallback(
    async (conversationId: string, messageId: string) => {
      if (runningRef.current) return;
      runningRef.current = true;
      setRunningSpeedTest(true);
      updateNetworkMessage(conversationId, messageId, (message) => ({
        ...message,
        state: 'running',
        error: undefined,
        speedTest: {
          progress: { phase: 'latency', percent: 0, currentMbps: 0 },
        },
      }));

      const res = await getServices().network.runSpeedTest((progress) => {
        if (!mountedRef.current) return;
        updateNetworkMessage(conversationId, messageId, (message) => ({
          ...message,
          state: 'running',
          speedTest: {
            ...message.speedTest,
            progress: {
              phase: progress.phase,
              percent: progress.percent,
              currentMbps: progress.currentMbps,
            },
          },
        }));
      });

      runningRef.current = false;
      if (!mountedRef.current) return;
      setRunningSpeedTest(false);

      if (!res.ok) {
        updateNetworkMessage(conversationId, messageId, (message) => ({
          ...message,
          state: 'error',
          error: res.error.message,
        }));
        return;
      }

      updateNetworkMessage(conversationId, messageId, (message) => ({
        ...message,
        state: 'done',
        speedTest: {
          result: {
            status: res.value.status,
            downMbps: res.value.downMbps,
            upMbps: res.value.upMbps,
            latencyMs: res.value.latencyMs,
            jitterMs: res.value.jitterMs,
            lossPct: res.value.lossPct,
            timestamp: res.value.timestamp,
            engine: 'NetPulse',
            errorMessage: res.value.errorMessage,
          },
        },
      }));
    },
    [updateNetworkMessage],
  );

  const runSkill = React.useCallback(
    async (conversationId: string, skill: ConsoleNetworkSkill) => {
      const now = Date.now();
      if (skill === 'speed_test') {
        appendMessage(
          conversationId,
          createNetworkMessage('speed_test', 'proposed', now),
        );
        return;
      }

      const message = createNetworkMessage(skill, 'loading', now);
      appendMessage(conversationId, message);

      const net = getServices().network;
      if (skill === 'status') {
        const res = await net.getLatest();
        if (!mountedRef.current) return;
        if (!res.ok) {
          updateNetworkMessage(conversationId, message.id, (current) => ({
            ...current,
            state: 'error',
            error: res.error.message,
          }));
          return;
        }
        updateNetworkMessage(conversationId, message.id, (current) => ({
          ...current,
          state: 'ready',
          status: {
            latencyMs: res.value.latencyMs,
            downMbps: res.value.downMbps,
            status: res.value.status,
            timestamp: res.value.timestamp,
            engine: 'NetPulse',
          },
        }));
        return;
      }

      const res = await net.getOutages(skill === 'last_outage' ? '30d' : '24h');
      if (!mountedRef.current) return;
      if (!res.ok) {
        updateNetworkMessage(conversationId, message.id, (current) => ({
          ...current,
          state: 'error',
          error: res.error.message,
        }));
        return;
      }
      const selected = latestOutage(res.value);
      const outages = summarizeOutages(
        skill === 'last_outage'
          ? selected
            ? [selected]
            : []
          : filterOutagesToday(res.value),
      );
      updateNetworkMessage(conversationId, message.id, (current) => ({
        ...current,
        state: 'ready',
        outages,
      }));
    },
    [appendMessage, updateNetworkMessage],
  );

  const runSpeedTest = React.useCallback(
    async (conversationId: string, messageId: string) => {
      if (runningRef.current) return;
      const net = getServices().network;
      const consent = await net.getConsent?.();
      if (!mountedRef.current) return;
      if (!needsSpeedTestConsent(consent)) {
        await executeSpeedTest(conversationId, messageId);
        return;
      }
      pendingRef.current = { conversationId, messageId };
      setConsentOpen(true);
    },
    [executeSpeedTest],
  );

  const approveConsent = React.useCallback(async () => {
    const pending = pendingRef.current;
    setConsentOpen(false);
    pendingRef.current = null;
    if (!pending) return;
    const stored = await getServices().network.setConsent?.(true);
    if (!mountedRef.current) return;
    if (!stored?.ok) {
      updateNetworkMessage(pending.conversationId, pending.messageId, (message) => ({
        ...message,
        state: 'error',
        error: 'Could not store Ookla consent. The speed test was not run.',
      }));
      return;
    }
    await executeSpeedTest(pending.conversationId, pending.messageId);
  }, [executeSpeedTest, updateNetworkMessage]);

  const useFallback = React.useCallback(() => {
    const pending = pendingRef.current;
    setConsentOpen(false);
    pendingRef.current = null;
    if (!pending) return;
    void executeSpeedTest(pending.conversationId, pending.messageId);
  }, [executeSpeedTest]);

  const cancelConsent = React.useCallback(() => {
    setConsentOpen(false);
    pendingRef.current = null;
  }, []);

  return {
    runningSpeedTest,
    consentOpen,
    runSkill,
    runSpeedTest,
    approveConsent,
    useFallback,
    cancelConsent,
  };
}
