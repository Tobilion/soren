// Phase 8h — import completed output from AskBar / Command Palette as a chat turn.

import React from 'react';
import {
  clearLastConsoleHandoff,
  getLastConsoleHandoff,
  type ConsoleCommandHandoff,
} from '@/core/commands';
import { eventBus } from '@/core/eventBus';
import {
  appendChatMessage,
  createConversation,
  createTextMessage,
  type ConsoleConversation,
} from './logic/chat';

function handoffConversation(
  handoff: ConsoleCommandHandoff,
  suffix = '',
): ConsoleConversation {
  const conversation = createConversation();
  let next = appendChatMessage(
    conversation,
    createTextMessage('user', handoff.rawCommand, undefined, conversation.createdAt),
  );
  if (handoff.outputLines.length > 0) {
    next = appendChatMessage(next, {
      id: `msg-handoff-${conversation.createdAt.toString(36)}${suffix}`,
      createdAt: conversation.createdAt + 1,
      role: 'assistant',
      kind: 'output',
      planId: `handoff-${conversation.createdAt.toString(36)}${suffix}`,
      command: handoff.rawCommand,
      cwd: '',
      lines: handoff.outputLines.map((text) => ({ stream: 'stdout', text })),
      running: false,
      exitCode: null,
      startedAt: conversation.createdAt,
    });
  } else {
    next = appendChatMessage(
      next,
      createTextMessage(
        'assistant',
        'Opened from the command palette. Ask me to run something next.',
        undefined,
        conversation.createdAt + 1,
      ),
    );
  }
  return next;
}

export interface UseConsoleHandoffOptions {
  chatState: 'loading' | 'ready' | 'error';
  addConversation: (conversation: ConsoleConversation) => void;
}

export function useConsoleHandoff({
  chatState,
  addConversation,
}: UseConsoleHandoffOptions): void {
  const pendingRef = React.useRef<ConsoleCommandHandoff | null>(null);

  React.useEffect(() => {
    if (chatState !== 'ready') {
      const handoff = getLastConsoleHandoff();
      if (handoff) pendingRef.current = handoff;
      return;
    }
    const handoff = pendingRef.current ?? getLastConsoleHandoff();
    pendingRef.current = null;
    if (!handoff) return;
    addConversation(handoffConversation(handoff));
    clearLastConsoleHandoff();
  }, [addConversation, chatState]);

  React.useEffect(() => {
    return eventBus.on('console.openCommand', (payload) => {
      if (chatState !== 'ready') {
        pendingRef.current = payload;
        return;
      }
      addConversation(handoffConversation(payload, '-event'));
      clearLastConsoleHandoff();
    });
  }, [addConversation, chatState]);
}
