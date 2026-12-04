// Phase 8h — conversation loading and persistence for the Console chat.
// Storage stays behind StorageService; this hook owns only the live list.

import React from 'react';
import { getServices } from '@/services';
import {
  appendChatMessage,
  createConversation,
  removeConversation,
  upsertConversation,
  type ConsoleChatMessage,
  type ConsoleConversation,
} from './logic/chat';
import { loadConversations, saveConversations } from './logic/conversations';

export interface ConsoleConversationsState {
  conversations: ConsoleConversation[];
  conversationsRef: React.MutableRefObject<ConsoleConversation[]>;
  activeId: string | null;
  setActiveId: React.Dispatch<React.SetStateAction<string | null>>;
  chatState: 'loading' | 'ready' | 'error';
  chatError: string | null;
  reload: () => void;
  commitConversations: (
    updater: (current: ConsoleConversation[]) => ConsoleConversation[],
  ) => void;
  mutateConversation: (
    conversationId: string,
    updater: (conversation: ConsoleConversation) => ConsoleConversation,
  ) => void;
  appendMessage: (conversationId: string, message: ConsoleChatMessage) => void;
  newConversation: () => string;
  addConversation: (conversation: ConsoleConversation) => void;
  renameConversation: (id: string, title: string) => void;
  deleteConversation: (id: string) => void;
}

export function useConsoleConversations(): ConsoleConversationsState {
  const [conversations, setConversations] = React.useState<ConsoleConversation[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [chatState, setChatState] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [chatError, setChatError] = React.useState<string | null>(null);
  const [loadTick, setLoadTick] = React.useState(0);

  const conversationsRef = React.useRef<ConsoleConversation[]>([]);
  const loadedRef = React.useRef(false);
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = React.useCallback(() => {
    setChatState('loading');
    setChatError(null);
    setLoadTick((tick) => tick + 1);
  }, []);

  React.useEffect(() => {
    let active = true;
    loadedRef.current = false;
    void loadConversations(getServices().storage).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setChatError(res.error.message);
        setChatState('error');
        return;
      }
      const next = res.value.length > 0 ? res.value : [createConversation()];
      loadedRef.current = true;
      conversationsRef.current = next;
      setConversations(next);
      setActiveId((current) =>
        current && next.some((conversation) => conversation.id === current)
          ? current
          : next[0]!.id,
      );
      setChatState('ready');
    });
    return () => {
      active = false;
    };
  }, [loadTick]);

  React.useEffect(() => {
    if (!loadedRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void saveConversations(getServices().storage, conversations);
    }, 250);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [conversations]);

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (loadedRef.current) {
        void saveConversations(getServices().storage, conversationsRef.current);
      }
    };
  }, []);

  const commitConversations = React.useCallback(
    (updater: (current: ConsoleConversation[]) => ConsoleConversation[]) => {
      const next = updater(conversationsRef.current);
      conversationsRef.current = next;
      setConversations(next);
    },
    [],
  );

  const mutateConversation = React.useCallback(
    (conversationId: string, updater: (conversation: ConsoleConversation) => ConsoleConversation) => {
      commitConversations((current) =>
        current.map((conversation) =>
          conversation.id === conversationId ? updater(conversation) : conversation,
        ),
      );
    },
    [commitConversations],
  );

  const appendMessage = React.useCallback(
    (conversationId: string, message: ConsoleChatMessage) => {
      mutateConversation(conversationId, (conversation) =>
        appendChatMessage(conversation, message),
      );
    },
    [mutateConversation],
  );

  const addConversation = React.useCallback(
    (conversation: ConsoleConversation) => {
      commitConversations((current) => upsertConversation(current, conversation));
      setActiveId(conversation.id);
    },
    [commitConversations],
  );

  const newConversation = React.useCallback(() => {
    const conversation = createConversation();
    addConversation(conversation);
    return conversation.id;
  }, [addConversation]);

  const renameConversation = React.useCallback(
    (id: string, title: string) => {
      commitConversations((current) =>
        current.map((conversation) =>
          conversation.id === id
            ? { ...conversation, title: title.trim().slice(0, 80) || conversation.title }
            : conversation,
        ),
      );
    },
    [commitConversations],
  );

  const deleteConversation = React.useCallback(
    (id: string) => {
      const next = removeConversation(conversationsRef.current, id);
      commitConversations(() => next);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
    },
    [activeId, commitConversations],
  );

  return {
    conversations,
    conversationsRef,
    activeId,
    setActiveId,
    chatState,
    chatError,
    reload,
    commitConversations,
    mutateConversation,
    appendMessage,
    newConversation,
    addConversation,
    renameConversation,
    deleteConversation,
  };
}
