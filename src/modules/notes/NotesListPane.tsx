import React from 'react';
import { Search } from 'lucide-react';
import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import type { NotesSortMode } from './logic';
import { NotesContextMenu } from './NotesContextMenu';
import { NotesFoldersOverview } from './NotesFoldersOverview';
import { buildNoteContextMenuItems, NoteListRow } from './NotesListRow';

const ROW_HEIGHT = 82;
const OVERSCAN = 6;

interface NotesListPaneProps {
  notes: NoteItem[];
  allNotes: NoteItem[];
  folders: NoteFolder[];
  selectedNoteId: string | null;
  selectedNoteIds: string[];
  folderFilter: 'all' | 'trash' | string;
  searchQuery: string;
  sortBy: NotesSortMode;
  viewMode: 'list' | 'folders';
  folderPage: number;
  listScrollTop: number;
  onSelectNote: (noteId: string) => void;
  onToggleSelectNote: (
    noteId: string,
    mods: { shiftKey?: boolean; ctrlKey?: boolean },
    visibleIds: string[],
  ) => void;
  onClearMultiSelect: () => void;
  onSearchChange: (q: string) => void;
  onSortChange: (sort: NotesSortMode) => void;
  onFolderPageChange: (page: number) => void;
  onScrollChange: (scrollTop: number) => void;
  onTogglePin: (noteId: string) => void;
  onDuplicateNote: (noteId: string) => void;
  onTrashNote: (noteId: string) => void;
  onRestoreNote: (noteId: string) => void;
  onDeletePermanently: (noteId: string) => void;
  onEmptyTrash: () => void;
  onBatchTrashSelected: () => void;
  onBatchMoveSelected: (folderId: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onFocusEditor?: () => void;
}

export function NotesListPane(props: NotesListPaneProps): React.ReactElement {
  const {
    notes,
    allNotes,
    folders,
    selectedNoteId,
    selectedNoteIds,
    folderFilter,
    searchQuery,
    sortBy,
    viewMode,
    folderPage,
    listScrollTop,
    onSelectNote,
    onToggleSelectNote,
    onClearMultiSelect,
    onSearchChange,
    onSortChange,
    onFolderPageChange,
    onScrollChange,
    onTogglePin,
    onDuplicateNote,
    onTrashNote,
    onRestoreNote,
    onDeletePermanently,
    onEmptyTrash,
    onBatchTrashSelected,
    onBatchMoveSelected,
    onRenameFolder,
    onDeleteFolder,
    onFocusEditor,
  } = props;

  const listRef = React.useRef<HTMLDivElement>(null);
  const restoredForViewRef = React.useRef<boolean>(false);
  const pendingArrowFocusIdRef = React.useRef<string | null>(null);
  const [viewportH, setViewportH] = React.useState(400);
  const [scrollTop, setScrollTop] = React.useState(listScrollTop);
  const [ctxMenu, setCtxMenu] = React.useState<{
    x: number;
    y: number;
    note: NoteItem;
    origin: HTMLElement | null;
  } | null>(null);

  React.useEffect(() => {
    if (viewMode !== 'list') {
      restoredForViewRef.current = false;
      return;
    }
    const el = listRef.current;
    if (!el) return;
    if (
      !restoredForViewRef.current &&
      listScrollTop > 0 &&
      Math.abs(el.scrollTop - listScrollTop) > 4
    ) {
      el.scrollTop = listScrollTop;
      setScrollTop(listScrollTop);
    }
    restoredForViewRef.current = true;
    setViewportH(el.clientHeight || 400);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 0) setViewportH(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [listScrollTop, viewMode]);

  React.useEffect(() => {
    const targetId = pendingArrowFocusIdRef.current;
    if (!targetId || selectedNoteId !== targetId) return;
    pendingArrowFocusIdRef.current = null;
    const btn = listRef.current?.querySelector<HTMLElement>(
      `[data-testid="notes-row-${targetId}"] button`,
    );
    btn?.focus({ preventScroll: true });
  }, [selectedNoteId]);

  if (viewMode === 'folders') {
    return (
      <NotesFoldersOverview
        folders={folders}
        allNotes={allNotes}
        folderPage={folderPage}
        onFolderPageChange={onFolderPageChange}
        onSelectNote={onSelectNote}
        onRenameFolder={onRenameFolder}
        onDeleteFolder={onDeleteFolder}
      />
    );
  }

  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportH / ROW_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(notes.length, startIdx + visibleCount);
  const visibleSlice = notes.slice(startIdx, endIdx);
  const visibleIds = notes.map((n) => n.id);
  const selectedSet = new Set(selectedNoteIds);

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (notes.length === 0) return;
    const curIdx = notes.findIndex((n) => n.id === selectedNoteId);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const targetIdx =
        e.key === 'ArrowDown'
          ? Math.min(notes.length - 1, curIdx < 0 ? 0 : curIdx + 1)
          : Math.max(0, curIdx <= 0 ? 0 : curIdx - 1);
      const next = notes[targetIdx];
      if (!next) return;
      pendingArrowFocusIdRef.current = next.id;
      onSelectNote(next.id);
      const topEdge = targetIdx * ROW_HEIGHT;
      if (listRef.current) {
        if (topEdge + ROW_HEIGHT > listRef.current.scrollTop + viewportH) {
          listRef.current.scrollTop = topEdge + ROW_HEIGHT - viewportH;
        } else if (topEdge < listRef.current.scrollTop) {
          listRef.current.scrollTop = topEdge;
        }
      }
      if (next.id === selectedNoteId) {
        pendingArrowFocusIdRef.current = null;
        const btn = listRef.current?.querySelector<HTMLElement>(
          `[data-testid="notes-row-${next.id}"] button`,
        );
        btn?.focus({ preventScroll: true });
      }
    } else if (e.key === 'Enter' && selectedNoteId) {
      e.preventDefault();
      onFocusEditor?.();
    } else if (e.key === 'Delete' && selectedNoteId && folderFilter !== 'trash') {
      e.preventDefault();
      onBatchTrashSelected();
    }
  };

  return (
    <section
      aria-label="Notes list"
      className="w-full md:w-56 shrink-0 border-r border-[var(--border)] flex flex-col min-h-0"
    >
      <div className="p-2.5 border-b border-[var(--border)] space-y-2">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-2.5 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes…"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full h-8 pl-8 pr-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="tabular-nums">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </span>
          {folderFilter === 'trash' && notes.length > 0 ? (
            <button
              type="button"
              onClick={onEmptyTrash}
              className="text-[var(--danger)] hover:underline cursor-pointer"
            >
              Empty trash
            </button>
          ) : (
            <select
              aria-label="Sort notes"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as NotesSortMode)}
              className="bg-transparent text-xs text-[var(--text-muted)] outline-none cursor-pointer"
            >
              <option value="updated">Sort: Updated</option>
              <option value="title">Sort: Title</option>
            </select>
          )}
        </div>

        {selectedNoteIds.length > 1 && folderFilter !== 'trash' && (
          <div
            data-testid="notes-batch-bar"
            className="flex items-center justify-between gap-1 px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[11px] text-[var(--heading)]"
          >
            <span className="font-medium tabular-nums">{selectedNoteIds.length} selected</span>
            <div className="flex items-center gap-1">
              <select
                aria-label="Move selected notes to folder"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) onBatchMoveSelected(e.target.value);
                  e.target.value = '';
                }}
                className="bg-[var(--surface)] text-[10px] rounded px-1 py-0.5 border border-[var(--border)] outline-none"
              >
                <option value="">Move…</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onBatchTrashSelected}
                className="px-1.5 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger)] font-medium cursor-pointer"
              >
                Trash
              </button>
              <button
                type="button"
                onClick={onClearMultiSelect}
                className="px-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>
        )}
      </div>

      <div
        ref={listRef}
        role="listbox"
        aria-label="Notes items"
        aria-multiselectable="true"
        tabIndex={0}
        onKeyDown={handleListKeyDown}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          setScrollTop(top);
          onScrollChange(top);
        }}
        className="flex-1 min-h-0 overflow-y-auto p-1.5 focus:outline-none"
      >
        {notes.length === 0 ? (
          <p
            data-testid="notes-empty-search"
            className="px-2.5 py-6 text-xs text-center text-[var(--text-muted)]"
          >
            {folderFilter === 'trash' ? 'Trash is empty.' : 'No matching notes.'}
          </p>
        ) : (
          <div style={{ height: `${notes.length * ROW_HEIGHT}px`, position: 'relative' }}>
            {visibleSlice.map((note, offset) => (
              <NoteListRow
                key={note.id}
                note={note}
                index={startIdx + offset}
                rowHeight={ROW_HEIGHT}
                active={note.id === selectedNoteId || selectedSet.has(note.id)}
                onSelect={(e) => {
                  if (e.shiftKey || e.ctrlKey || e.metaKey) {
                    onToggleSelectNote(
                      note.id,
                      { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey || e.metaKey },
                      visibleIds,
                    );
                  } else {
                    onSelectNote(note.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtxMenu({ x: e.clientX, y: e.clientY, note, origin: e.currentTarget });
                }}
                onRestore={() => onRestoreNote(note.id)}
                onDeletePermanently={() => onDeletePermanently(note.id)}
              />
            ))}
          </div>
        )}
      </div>

      {ctxMenu && (
        <NotesContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildNoteContextMenuItems(ctxMenu.note, {
            onSelect: onSelectNote,
            onTogglePin,
            onDuplicate: onDuplicateNote,
            onTrash: onTrashNote,
            onRestore: onRestoreNote,
            onDelete: onDeletePermanently,
          })}
          restoreFocusTo={ctxMenu.origin}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </section>
  );
}
