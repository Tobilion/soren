import React from 'react';
import { FilePlus2, Pin } from 'lucide-react';
import type { WidgetProps } from '@/contract';
import { Button } from '@/ui/primitives';
import { buildNoteSnippet } from './logic';
import { useNotesStore } from './notesStore';

export function NotesWidget({ onExpand }: WidgetProps): React.ReactElement {
  const notes = useNotesStore((s) => s.notes);
  const loadState = useNotesStore((s) => s.loadState);
  const load = useNotesStore((s) => s.load);
  const selectNote = useNotesStore((s) => s.selectNote);
  const createNote = useNotesStore((s) => s.createNote);

  React.useEffect(() => {
    if (loadState === 'idle') {
      void load();
    }
  }, [loadState, load]);

  const topNotes = React.useMemo(
    () =>
      notes
        .filter((n) => n.trashedAt === null)
        .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.updatedAt - a.updatedAt))
        .slice(0, 4),
    [notes],
  );

  return (
    <div
      data-testid="notes-compact-widget"
      className="p-3.5 h-full flex flex-col justify-between gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[var(--heading)]">Quick Notes</p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {notes.filter((n) => n.trashedAt === null).length} active
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label="Quick new note"
            onClick={() => {
              createNote();
              onExpand();
            }}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="secondary" onClick={onExpand}>
            Expand
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto">
        {topNotes.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">No active notes.</p>
        ) : (
          topNotes.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => {
                selectNote(note.id);
                onExpand();
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-2)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-[var(--heading)] truncate">
                  {note.title}
                </span>
                {note.pinned && <Pin className="w-3 h-3 shrink-0 text-[var(--accent)]" />}
              </div>
              <p className="text-[10px] text-[var(--text-muted)] truncate">
                {buildNoteSnippet(note.content, 56)}
              </p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
