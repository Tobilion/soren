import React from 'react';
import { Bold, Eye, Hash, Italic, Link2, X } from 'lucide-react';
import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import type { BacklinkEntry } from './logic';

interface NotesEditorToolbarProps {
  note: NoteItem;
  currentFolder?: NoteFolder;
  words: number;
  viewMode: 'split' | 'edit' | 'preview';
  onCycleViewMode: () => void;
  onWrapSelection: (before: string, after: string, fallback: string) => void;
  onUpdateTags: (tags: string[]) => void;
}

export function NotesEditorToolbar({
  note,
  currentFolder,
  words,
  viewMode,
  onCycleViewMode,
  onWrapSelection,
  onUpdateTags,
}: NotesEditorToolbarProps): React.ReactElement {
  const [tagDraft, setTagDraft] = React.useState('');
  const [addingTag, setAddingTag] = React.useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        {currentFolder && (
          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[11px] text-[var(--text-muted)]">
            {currentFolder.name}
          </span>
        )}
        <span
          className="text-[11px] text-[var(--text-muted)] tabular-nums"
          data-testid="notes-word-count"
        >
          {words} {words === 1 ? 'word' : 'words'}
        </span>
        {note.tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--text-muted)]"
          >
            #{tag}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onUpdateTags(note.tags.filter((t) => t !== tag))}
              className="hover:text-[var(--danger)] cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}
        {addingTag ? (
          <input
            type="text"
            autoFocus
            aria-label="New tag"
            placeholder="tag"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onBlur={() => {
              const clean = tagDraft.replace(/^#/, '').trim().toLowerCase();
              if (clean && !note.tags.includes(clean)) {
                onUpdateTags([...note.tags, clean]);
              }
              setTagDraft('');
              setAddingTag(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') {
                setTagDraft('');
                setAddingTag(false);
              }
            }}
            className="w-20 px-1.5 py-0.5 text-[11px] rounded bg-[var(--surface)] border border-[var(--border-strong)] outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAddingTag(true)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <Hash className="w-2.5 h-2.5" />
            Add tag
          </button>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Bold (Ctrl+B)"
          onClick={() => onWrapSelection('**', '**', 'bold text')}
          className="p-1 rounded hover:bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Italic (Ctrl+I)"
          onClick={() => onWrapSelection('*', '*', 'italic text')}
          className="p-1 rounded hover:bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Insert wikilink (Ctrl+L)"
          onClick={() => onWrapSelection('[[', ']]', 'AVL rotations')}
          className="p-1 rounded hover:bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="notes-preview-toggle"
          aria-label="Cycle editor view (Split / Edit / Preview)"
          onClick={onCycleViewMode}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--text)] cursor-pointer"
        >
          <Eye className="w-3 h-3" />
          {viewMode === 'split' ? 'Split' : viewMode === 'preview' ? 'Preview' : 'Edit'}
        </button>
      </div>
    </div>
  );
}

export function NotesBacklinksPanel({
  inbound,
  tags,
  layout,
  onSelectSourceNote,
}: {
  inbound: BacklinkEntry[];
  tags: string[];
  layout: 'sidebar' | 'footer';
  onSelectSourceNote: (id: string) => void;
}): React.ReactElement {
  if (layout === 'sidebar') {
    return (
      <aside
        aria-label="Note backlinks"
        data-testid="notes-backlinks-panel"
        className="w-44 shrink-0 border-l border-[var(--border)] bg-[var(--surface-2)]/40 p-3 flex flex-col gap-3 overflow-y-auto"
      >
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-[var(--heading)] block">
            Linked from ({inbound.length})
          </span>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {tags.slice(0, 4).map((t) => (
                <span
                  key={t}
                  className="px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[10px] text-[var(--text-muted)]"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        {inbound.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)]">No inbound wikilinks yet.</p>
        ) : (
          <div className="space-y-1.5">
            {inbound.map((entry) => (
              <button
                key={entry.sourceId}
                type="button"
                onClick={() => onSelectSourceNote(entry.sourceId)}
                title={entry.excerpt}
                className="w-full text-left px-2.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer space-y-0.5"
              >
                <span className="block text-xs font-medium text-[var(--text)] truncate">
                  {entry.sourceTitle}
                </span>
                {entry.excerpt && (
                  <span className="block text-[10px] text-[var(--text-muted)] truncate">
                    {entry.excerpt}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </aside>
    );
  }

  return (
    <footer
      data-testid="notes-backlinks-panel"
      className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-2)]/60 shrink-0"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-semibold text-[var(--heading)]">
          Linked from ({inbound.length})
        </span>
      </div>
      {inbound.length === 0 ? (
        <p className="text-[11px] text-[var(--text-muted)]">No inbound wikilinks yet.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {inbound.map((entry) => (
            <button
              key={entry.sourceId}
              type="button"
              onClick={() => onSelectSourceNote(entry.sourceId)}
              title={entry.excerpt}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
            >
              {entry.sourceTitle}
            </button>
          ))}
        </div>
      )}
    </footer>
  );
}
