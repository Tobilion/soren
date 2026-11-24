import React from 'react';
import { format } from 'date-fns';
import { Download, Pin, PinOff, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import { Button } from '@/ui/primitives';
import {
  countWords,
  normalizeTitleKey,
  renderNoteMarkdown,
  toggleMarkdownTask,
  type BacklinkIndex,
} from './logic';
import { NotesBacklinksPanel, NotesEditorToolbar } from './NotesEditorParts';

interface NotesEditorPaneProps {
  note: NoteItem;
  allNotes: NoteItem[];
  folders: NoteFolder[];
  backlinks: BacklinkIndex;
  viewMode: 'split' | 'edit' | 'preview';
  showBacklinksSidebar: boolean;
  compactEditor: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeViewMode: (mode: 'split' | 'edit' | 'preview') => void;
  onUpdateDraft: (
    noteId: string,
    patch: Partial<Pick<NoteItem, 'content' | 'tags' | 'folderId' | 'pinned'>>,
  ) => void;
  onRenameNote: (noteId: string, title: string) => void;
  onTogglePin: (noteId: string) => void;
  onTrashNote: (noteId: string) => void;
  onOpenWikilink: (target: string) => void;
  onSelectSourceNote: (noteId: string) => void;
}

export function NotesEditorPane({
  note,
  allNotes,
  folders,
  backlinks,
  viewMode,
  showBacklinksSidebar,
  compactEditor,
  textareaRef,
  onChangeViewMode,
  onUpdateDraft,
  onRenameNote,
  onTogglePin,
  onTrashNote,
  onOpenWikilink,
  onSelectSourceNote,
}: NotesEditorPaneProps): React.ReactElement {
  const [titleDraft, setTitleDraft] = React.useState<{ noteId: string; value: string } | null>(
    null,
  );
  const [acQuery, setAcQuery] = React.useState<{
    noteId: string;
    prefix: string;
    start: number;
  } | null>(null);

  const effectiveTitle = titleDraft?.noteId === note.id ? titleDraft.value : note.title;
  const activeAcQuery = acQuery?.noteId === note.id ? acQuery : null;
  const effectiveViewMode: 'split' | 'edit' | 'preview' =
    compactEditor && viewMode === 'split' ? 'edit' : viewMode;

  const commitTitle = () => {
    const clean = effectiveTitle.trim();
    if (clean && clean !== note.title) {
      onRenameNote(note.id, clean);
    }
    setTitleDraft(null);
  };

  const historyRef = React.useRef<Record<string, { past: string[]; future: string[] }>>({});

  const commitEdit = (nextContent: string) => {
    if (nextContent === note.content) return;
    const entry = historyRef.current[note.id] ?? { past: [], future: [] };
    if (entry.past[entry.past.length - 1] !== note.content) {
      entry.past = [...entry.past.slice(-49), note.content];
    }
    entry.future = [];
    historyRef.current[note.id] = entry;
    onUpdateDraft(note.id, { content: nextContent });
  };

  const undoEdit = () => {
    const entry = historyRef.current[note.id];
    if (!entry || entry.past.length === 0) return;
    const prev = entry.past[entry.past.length - 1]!;
    entry.past = entry.past.slice(0, -1);
    entry.future = [note.content, ...entry.future.slice(0, 49)];
    onUpdateDraft(note.id, { content: prev });
  };

  const redoEdit = () => {
    const entry = historyRef.current[note.id];
    if (!entry || entry.future.length === 0) return;
    const next = entry.future[0]!;
    entry.future = entry.future.slice(1);
    entry.past = [...entry.past.slice(-49), note.content];
    onUpdateDraft(note.id, { content: next });
  };

  const wrapSelection = (before: string, after: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = note.content.slice(start, end) || fallbackText;
    const next = note.content.slice(0, start) + before + selected + after + note.content.slice(end);
    commitEdit(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const detectWikilinkAutocomplete = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const openIdx = before.lastIndexOf('[[');
    if (openIdx === -1) {
      setAcQuery(null);
      return;
    }
    const fragment = before.slice(openIdx + 2);
    if (fragment.includes(']]') || fragment.includes('\n')) {
      setAcQuery(null);
      return;
    }
    setAcQuery({ noteId: note.id, prefix: fragment.trim().toLowerCase(), start: openIdx });
  };

  const acCandidates = React.useMemo(() => {
    if (!activeAcQuery) return [];
    return allNotes
      .filter(
        (n) =>
          n.trashedAt === null &&
          n.id !== note.id &&
          n.title.toLowerCase().includes(activeAcQuery.prefix),
      )
      .slice(0, 6);
  }, [activeAcQuery, allNotes, note.id]);

  const insertAutocomplete = (targetTitle: string) => {
    const el = textareaRef.current;
    if (!el || !activeAcQuery) return;
    const caret = el.selectionStart ?? note.content.length;
    const next =
      note.content.slice(0, activeAcQuery.start) + `[[${targetTitle}]]` + note.content.slice(caret);
    commitEdit(next);
    setAcQuery(null);
    const nextPos = activeAcQuery.start + targetTitle.length + 4;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleExportMd = () => {
    const blob = new Blob([note.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const inbound = backlinks.byTargetKey.get(normalizeTitleKey(note.title)) ?? [];
  const words = countWords(note.content);
  const rendered = React.useMemo(
    () => renderNoteMarkdown(note.content, backlinks.resolvedKeys),
    [note.content, backlinks.resolvedKeys],
  );
  const currentFolder = folders.find((f) => f.id === note.folderId);

  return (
    <div className="flex-1 min-w-0 flex min-h-0 overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <div className="px-4 pt-2.5 pb-2 border-b border-[var(--border)] space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {format(note.updatedAt, 'MMM yyyy')}
            </span>

            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                onClick={() => onTogglePin(note.id)}
              >
                {note.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Export note markdown"
                onClick={handleExportMd}
              >
                <Download className="w-3.5 h-3.5" />
              </Button>
              {note.trashedAt === null && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move note to Trash"
                  onClick={() => onTrashNote(note.id)}
                >
                  <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                </Button>
              )}
            </div>
          </div>

          <input
            type="text"
            aria-label="Note title"
            data-testid="notes-title-input"
            value={effectiveTitle}
            onChange={(e) => setTitleDraft({ noteId: note.id, value: e.target.value })}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitTitle();
                textareaRef.current?.focus();
              }
            }}
            className="w-full bg-transparent font-serif-display text-xl font-semibold text-[var(--heading)] outline-none border-b border-transparent focus:border-[var(--border-strong)] pb-0.5"
          />

          <NotesEditorToolbar
            note={note}
            currentFolder={currentFolder}
            words={words}
            viewMode={effectiveViewMode}
            onCycleViewMode={() =>
              onChangeViewMode(
                effectiveViewMode === 'split'
                  ? 'preview'
                  : effectiveViewMode === 'preview'
                    ? 'edit'
                    : 'split',
              )
            }
            onWrapSelection={wrapSelection}
            onUpdateTags={(tags) => onUpdateDraft(note.id, { tags })}
          />
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          {effectiveViewMode !== 'preview' && (
            <div
              className={cn(
                'relative flex-1 min-w-0 flex flex-col',
                effectiveViewMode === 'split' && 'border-r border-[var(--border)]',
              )}
            >
              <textarea
                ref={textareaRef}
                aria-label="Note markdown editor"
                data-testid="notes-editor-textarea"
                value={note.content}
                onChange={(e) => {
                  commitEdit(e.target.value);
                  detectWikilinkAutocomplete(e.target.value, e.target.selectionStart ?? 0);
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                    e.preventDefault();
                    wrapSelection('**', '**', 'bold text');
                  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                    e.preventDefault();
                    wrapSelection('*', '*', 'italic text');
                  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
                    e.preventDefault();
                    wrapSelection('[[', ']]', 'Note title');
                  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                    e.preventDefault();
                    if (e.shiftKey) redoEdit();
                    else undoEdit();
                  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                    e.preventDefault();
                    redoEdit();
                  } else if (e.key === 'Escape' && activeAcQuery) {
                    setAcQuery(null);
                  }
                }}
                className="w-full h-full p-4 bg-transparent text-sm font-ui text-[var(--text)] leading-relaxed resize-none focus:outline-none"
              />

              {activeAcQuery && acCandidates.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Wikilink suggestions"
                  className="absolute left-4 bottom-3 z-[var(--z-popover)] w-64 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] p-1 space-y-0.5"
                >
                  <p className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Link to note
                  </p>
                  {acCandidates.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => insertAutocomplete(cand.title)}
                      className="w-full text-left px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer truncate"
                    >
                      {cand.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {effectiveViewMode !== 'edit' && (
            <div className="flex-1 min-w-0 overflow-y-auto p-4">
              {rendered.truncated && (
                <div className="mb-3 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--warn-soft)] text-[11px] text-[var(--warn)]">
                  Long note ({rendered.totalChars.toLocaleString()} chars): preview capped at 12,000
                  characters for speed.
                </div>
              )}
              <div
                data-testid="notes-markdown-preview"
                className="soren-prose"
                onClick={(e) => {
                  const el = e.target as HTMLElement;
                  const cb = el.closest<HTMLInputElement>('input[data-task-index]');
                  if (cb && cb.dataset.taskIndex !== undefined) {
                    const nextContent = toggleMarkdownTask(
                      note.content,
                      Number(cb.dataset.taskIndex),
                    );
                    commitEdit(nextContent);
                    return;
                  }
                  const link = el.closest<HTMLElement>('[data-wikilink]');
                  if (link?.dataset.wikilink) {
                    onOpenWikilink(link.dataset.wikilink);
                  }
                }}
                dangerouslySetInnerHTML={{ __html: rendered.html }}
              />
            </div>
          )}
        </div>

        {!showBacklinksSidebar && (
          <NotesBacklinksPanel
            inbound={inbound}
            tags={note.tags}
            layout="footer"
            onSelectSourceNote={onSelectSourceNote}
          />
        )}
      </div>

      {showBacklinksSidebar && (
        <NotesBacklinksPanel
          inbound={inbound}
          tags={note.tags}
          layout="sidebar"
          onSelectSourceNote={onSelectSourceNote}
        />
      )}
    </div>
  );
}
