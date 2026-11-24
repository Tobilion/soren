import React from 'react';
import { Pin, Play, Search, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ConsoleHistoryEntry } from '@/services/console/console.types';

export interface HistorySidebarProps {
  entries: ConsoleHistoryEntry[];
  loading: boolean;
  onRerun: (command: string) => void;
  onTogglePin: (id: string) => void;
  onClear: () => void;
}

export function HistorySidebar({
  entries,
  loading,
  onRerun,
  onTogglePin,
  onClear,
}: HistorySidebarProps): React.ReactElement {
  const [query, setQuery] = React.useState('');

  const sortedFiltered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? entries.filter(
          (e) =>
            e.rawInput.toLowerCase().includes(q) ||
            e.resolvedCommand.toLowerCase().includes(q) ||
            e.project.toLowerCase().includes(q),
        )
      : entries;
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.ranAt - a.ranAt;
    });
  }, [entries, query]);

  return (
    <aside
      aria-label="Command history"
      className="w-52 shrink-0 border-r border-[var(--terminal-border)] flex flex-col min-h-0 bg-[var(--surface-terminal)]"
    >
      <div className="p-3 pb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--terminal-muted)]">History</span>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            title="Clear command history"
            aria-label="Clear command history"
            className="text-[var(--terminal-muted)] hover:text-[var(--terminal-text)] p-1 rounded-[var(--radius-sm)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="px-3 pb-2">
        <div className="relative flex items-center">
          <Search
            className="w-3 h-3 text-[var(--terminal-muted)] absolute left-2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter history…"
            aria-label="Filter command history"
            className="w-full h-7 pl-7 pr-2 rounded-[var(--radius-sm)] border border-[var(--terminal-border)] bg-transparent text-xs text-[var(--terminal-text)] placeholder:text-[var(--terminal-muted)] focus:outline-2 focus:outline-[var(--accent)]"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 space-y-1">
        {loading ? (
          <p className="px-2 py-2 text-xs text-[var(--terminal-muted)]">Loading history…</p>
        ) : sortedFiltered.length === 0 ? (
          <p className="px-2 py-2 text-xs text-[var(--terminal-muted)]">
            {query ? 'No matching commands' : 'No history yet'}
          </p>
        ) : (
          sortedFiltered.map((item) => (
            <div
              key={item.id}
              data-testid={`console-history-item-${item.id}`}
              className="group flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1.5 hover:bg-[var(--chrome-terminal-hover)] transition-colors"
            >
              <button
                type="button"
                onClick={() => onRerun(item.rawInput)}
                title={`Load & interpret "${item.rawInput}"`}
                className="flex-1 min-w-0 text-left text-xs text-[var(--terminal-muted)] group-hover:text-[var(--terminal-text)] truncate cursor-pointer"
              >
                {item.rawInput}
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(item.id)}
                aria-label={item.pinned ? `Unpin ${item.rawInput}` : `Pin ${item.rawInput}`}
                aria-pressed={item.pinned}
                className={cn(
                  'p-1 rounded-[4px] cursor-pointer shrink-0',
                  item.pinned
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--terminal-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100',
                )}
              >
                <Pin className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onRerun(item.rawInput)}
                aria-label={`Re-run ${item.rawInput}`}
                className="p-1 rounded-[4px] text-[var(--terminal-muted)] hover:text-[var(--terminal-text)] opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer shrink-0"
              >
                <Play className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
