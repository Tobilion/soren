import React from 'react';
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ConsoleHistoryEntry } from '@/services/console/console.types';
import { HistorySidebar } from './HistorySidebar';
import type { ConsoleConversation } from './logic/chat';

export interface ChatSidebarProps {
  conversations: readonly ConsoleConversation[];
  activeId: string | null;
  loading: boolean;
  history: ConsoleHistoryEntry[];
  historyLoading: boolean;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onRerunHistory: (command: string) => void;
  onTogglePinHistory: (id: string) => void;
  onClearHistory: () => void;
}

function relativeTime(timestamp: number): string {
  const delta = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(delta / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ChatSidebar({
  conversations,
  activeId,
  loading,
  history,
  historyLoading,
  onNew,
  onSelect,
  onRename,
  onDelete,
  onRerunHistory,
  onTogglePinHistory,
  onClearHistory,
}: ChatSidebarProps): React.ReactElement {
  const [tab, setTab] = React.useState<'chats' | 'history'>('chats');
  const [query, setQuery] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editValue, setEditValue] = React.useState('');
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((conversation) => {
      if (conversation.title.toLowerCase().includes(q)) return true;
      return conversation.messages.some((message) =>
        message.kind === 'text' ? message.text.toLowerCase().includes(q) : false,
      );
    });
  }, [conversations, query]);

  const beginRename = (conversation: ConsoleConversation) => {
    setEditingId(conversation.id);
    setEditValue(conversation.title);
    setConfirmDeleteId(null);
  };

  const commitRename = () => {
    if (!editingId) return;
    onRename(editingId, editValue);
    setEditingId(null);
  };

  return (
    <aside
      aria-label="Console sidebar"
      className="w-56 shrink-0 border-r border-[var(--border)] flex flex-col min-h-0 bg-[var(--surface-2)]"
    >
      <div className="p-2 border-b border-[var(--border)] flex items-center gap-1">
        <button
          type="button"
          onClick={() => setTab('chats')}
          aria-pressed={tab === 'chats'}
          className={cn(
            'flex-1 h-7 rounded-[var(--radius-sm)] text-xs font-medium cursor-pointer transition-colors',
            tab === 'chats'
              ? 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]',
          )}
        >
          Chats
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          aria-pressed={tab === 'history'}
          className={cn(
            'flex-1 h-7 rounded-[var(--radius-sm)] text-xs font-medium cursor-pointer transition-colors',
            tab === 'history'
              ? 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]',
          )}
        >
          History
        </button>
      </div>

      {tab === 'history' ? (
        <HistorySidebar
          className="flex-1"
          entries={history}
          loading={historyLoading}
          onRerun={onRerunHistory}
          onTogglePin={onTogglePinHistory}
          onClear={onClearHistory}
        />
      ) : (
        <>
          <div className="p-2 pb-1.5">
            <button
              type="button"
              onClick={() => {
                onNew();
                setEditingId(null);
                setConfirmDeleteId(null);
              }}
              data-testid="console-conversation-new"
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New conversation
            </button>
          </div>

          <div className="px-2 pb-2">
            <div className="relative flex items-center">
              <Search
                className="w-3 h-3 text-[var(--text-muted)] absolute left-2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter conversations…"
                aria-label="Filter conversations"
                data-testid="console-conversation-filter"
                className="w-full h-7 pl-7 pr-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-2 focus:outline-[var(--focus)]"
              />
            </div>
          </div>

          <div
            data-testid="console-conversation-list"
            className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-1"
          >
            {loading ? (
              <p className="px-2 py-2 text-xs text-[var(--text-muted)]">Loading conversations…</p>
            ) : filtered.length === 0 ? (
              <p className="px-2 py-2 text-xs text-[var(--text-muted)]">
                {query ? 'No matching conversations' : 'No conversations yet'}
              </p>
            ) : (
              filtered.map((conversation) => {
                const isActive = conversation.id === activeId;
                const isEditing = conversation.id === editingId;
                const isConfirming = conversation.id === confirmDeleteId;
                return (
                  <div
                    key={conversation.id}
                    data-testid={`console-conversation-item-${conversation.id}`}
                    className={cn(
                      'group rounded-[var(--radius-sm)] border',
                      isActive
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                        : 'border-transparent hover:bg-[var(--surface)]',
                    )}
                  >
                    {isEditing ? (
                      <div className="p-1.5 flex items-center gap-1">
                        <input
                          autoFocus
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          onBlur={commitRename}
                          aria-label={`Rename ${conversation.title}`}
                          className="flex-1 min-w-0 h-6 px-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] focus:outline-2 focus:outline-[var(--focus)]"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => onSelect(conversation.id)}
                          aria-current={isActive ? 'true' : undefined}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <MessageSquare
                              className="w-3 h-3 shrink-0 text-[var(--text-muted)]"
                              aria-hidden="true"
                            />
                            <span className="truncate text-xs font-medium text-[var(--text)]">
                              {conversation.title}
                            </span>
                          </span>
                          <span className="block pl-[18px] text-[10px] text-[var(--text-muted)]">
                            {relativeTime(conversation.updatedAt)} ·{' '}
                            {conversation.messages.length} messages
                          </span>
                        </button>
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onDelete(conversation.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Confirm delete ${conversation.title}`}
                              className="p-1 rounded-[4px] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer shrink-0"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label="Cancel delete"
                              className="p-1 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => beginRename(conversation)}
                              aria-label={`Rename ${conversation.title}`}
                              className="p-1 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer shrink-0"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(conversation.id)}
                              aria-label={`Delete ${conversation.title}`}
                              className="p-1 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--danger)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </aside>
  );
}
