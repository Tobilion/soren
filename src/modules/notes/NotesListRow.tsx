import React from 'react';
import { format } from 'date-fns';
import { Pin, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NoteItem } from '@/services/notes/notes.types';
import { buildNoteSnippet } from './logic';
import type { ContextMenuItem } from './NotesContextMenu';

interface NoteListRowProps {
  note: NoteItem;
  index: number;
  rowHeight: number;
  active: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => void;
  onRestore: () => void;
  onDeletePermanently: () => void;
}

export function NoteListRow({
  note,
  index,
  rowHeight,
  active,
  onSelect,
  onContextMenu,
  onRestore,
  onDeletePermanently,
}: NoteListRowProps): React.ReactElement {
  return (
    <div
      role="option"
      aria-selected={active}
      draggable={note.trashedAt === null}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/soren-note-id', note.id);
      }}
      onContextMenu={onContextMenu}
      style={{
        position: 'absolute',
        top: `${index * rowHeight}px`,
        left: 0,
        right: 0,
        height: `${rowHeight - 4}px`,
      }}
      data-testid={`notes-row-${note.id}`}
      className={cn(
        'rounded-[var(--radius-sm)] px-2.5 py-1.5 transition-colors border overflow-hidden',
        active
          ? 'bg-[var(--accent-soft)] border-[var(--border-strong)] shadow-[var(--shadow-sm)]'
          : 'border-transparent hover:bg-[var(--surface-2)]',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="w-full text-left cursor-pointer space-y-0.5"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-serif-display text-sm font-medium text-[var(--heading)] truncate">
            {note.title}
          </span>
          {note.pinned && (
            <Pin className="w-3 h-3 shrink-0 text-[var(--accent)]" aria-label="Pinned" />
          )}
        </div>
        <p className="text-[11px] text-[var(--text-muted)] truncate">
          {buildNoteSnippet(note.content, 64)}
        </p>
        <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)] tabular-nums">
          <span className="truncate">
            {note.tags
              .slice(0, 2)
              .map((t) => `#${t}`)
              .join(' ')}
          </span>
          {note.trashedAt !== null ? (
            <span className="inline-flex items-center gap-2 shrink-0">
              <span
                role="button"
                tabIndex={0}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onRestore();
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    ev.stopPropagation();
                    onRestore();
                  }
                }}
                className="inline-flex items-center gap-0.5 text-[var(--ok)] hover:underline"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Restore
              </span>
              <span
                role="button"
                tabIndex={0}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onDeletePermanently();
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    ev.stopPropagation();
                    onDeletePermanently();
                  }
                }}
                className="inline-flex items-center gap-0.5 text-[var(--danger)] hover:underline"
              >
                <Trash2 className="w-2.5 h-2.5" /> Del
              </span>
            </span>
          ) : (
            <span className="shrink-0">{format(note.updatedAt, 'MMM d')}</span>
          )}
        </div>
      </button>
    </div>
  );
}

export function buildNoteContextMenuItems(
  note: NoteItem,
  actions: {
    onSelect: (id: string) => void;
    onTogglePin: (id: string) => void;
    onDuplicate: (id: string) => void;
    onTrash: (id: string) => void;
    onRestore: (id: string) => void;
    onDelete: (id: string) => void;
  },
): ContextMenuItem[] {
  if (note.trashedAt !== null) {
    return [
      { id: 'restore', label: 'Restore note', onSelect: () => actions.onRestore(note.id) },
      {
        id: 'delete',
        label: 'Delete permanently',
        danger: true,
        onSelect: () => actions.onDelete(note.id),
      },
    ];
  }
  return [
    { id: 'open', label: 'Open note', onSelect: () => actions.onSelect(note.id) },
    {
      id: 'pin',
      label: note.pinned ? 'Unpin note' : 'Pin note',
      onSelect: () => actions.onTogglePin(note.id),
    },
    { id: 'dup', label: 'Duplicate note', onSelect: () => actions.onDuplicate(note.id) },
    {
      id: 'trash',
      label: 'Move to Trash',
      danger: true,
      onSelect: () => actions.onTrash(note.id),
    },
  ];
}
