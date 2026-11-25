import React from 'react';
import type { WindowProps } from '@/contract';
import { eventBus } from '@/core/eventBus';
import { registerWindowCloseGuard } from '@/core/windowCloseGuard';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import { Button, EmptyState, ErrorState, Skeleton } from '@/ui/primitives';
import { buildBacklinkIndex, filterAndSortNotes } from './logic';
import type { StageAExport, StageAImportResult } from '@/contract/stageA';
import { NotesEditorPane } from './NotesEditorPane';
import { NotesFolderTree } from './NotesFolderTree';
import { NotesListPane } from './NotesListPane';
import { useNotesStore } from './notesStore';
import { NotesCloseGuardDialog, NotesTopBar } from './NotesWindowChrome';

export function NotesWindow({
  windowId,
  isFocused,
  onRequestClose,
}: WindowProps): React.ReactElement {
  const s = useNotesStore();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [containerWidth, setContainerWidth] = React.useState(960);
  const [mobilePane, setMobilePane] = React.useState<'folders' | 'list' | 'editor'>('list');
  const [closePromptOpen, setClosePromptOpen] = React.useState(false);
  const [stageAStatus, setStageAStatus] = React.useState<string | null>(null);

  const notesFaultMode = useMockControlsStore((m) => m.notesFaultMode);
  const prevFaultRef = React.useRef(notesFaultMode);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    setContainerWidth(el.clientWidth || 960);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { load: notesLoad, selectNote, createNote } = s;

  React.useEffect(() => {
    if (s.loadState === 'idle') void notesLoad();
  }, [s.loadState, notesLoad]);

  React.useEffect(() => {
    const prev = prevFaultRef.current;
    if (prev === notesFaultMode) return;
    prevFaultRef.current = notesFaultMode;
    if (notesFaultMode !== 'fail-save' || prev !== 'normal') void notesLoad(true);
  }, [notesFaultMode, notesLoad]);

  React.useEffect(() => {
    return eventBus.on('notes.openNote', ({ noteId }) => {
      selectNote(noteId);
      setMobilePane('editor');
    });
  }, [selectNote]);

  // Stage A (browser prototype) data: export/import via the typed IPC API (storage:stageA:*).
  const handleExportStageA = async (): Promise<void> => {
    setStageAStatus('Exporting Stage A data…');
    try {
      const res = await window.soren.invoke<StageAExport>('storage:stageA:export', {});
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `soren-stageA-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStageAStatus(`Exported ${res.entries.length} entries.`);
    } catch (error) {
      setStageAStatus(`Export failed: ${(error as Error).message}`);
    }
  };

  const handleImportStageA = async (file: File): Promise<void> => {
    setStageAStatus('Reading Stage A export…');
    try {
      const data = JSON.parse(await file.text());
      const res = await window.soren.invoke<StageAImportResult>('storage:stageA:import', { data });
      const anomalies = res.anomalies?.length ? `, ${res.anomalies.length} anomalies` : '';
      setStageAStatus(`Imported ${res.imported} entries${anomalies}.`);
    } catch (error) {
      setStageAStatus(`Import failed: ${(error as Error).message}`);
    }
  };

  React.useEffect(() => {
    return registerWindowCloseGuard(windowId, () => {
      const cur = useNotesStore.getState();
      if (cur.dirty || cur.saveState === 'saving' || cur.saveState === 'failed') {
        setClosePromptOpen(true);
        return false;
      }
      return true;
    });
  }, [windowId]);

  React.useEffect(() => {
    if (!isFocused) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createNote();
        setMobilePane('editor');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFocused, createNote]);

  const activeNotes = React.useMemo(() => s.notes.filter((n) => n.trashedAt === null), [s.notes]);
  const trashCount = s.notes.length - activeNotes.length;
  const allTags = React.useMemo(() => {
    const set = new Set<string>();
    for (const n of activeNotes) for (const t of n.tags) set.add(t);
    return Array.from(set).sort();
  }, [activeNotes]);

  const filtered = React.useMemo(
    () =>
      filterAndSortNotes(s.notes, {
        folderFilter: s.folderFilter,
        folders: s.folders,
        activeTag: s.activeTag,
        query: s.searchQuery,
        sortBy: s.sortBy,
      }),
    [s.notes, s.folderFilter, s.folders, s.activeTag, s.searchQuery, s.sortBy],
  );

  const backlinks = React.useMemo(() => buildBacklinkIndex(s.notes), [s.notes]);
  const selectedNote = s.notes.find((n) => n.id === s.selectedNoteId) ?? filtered.items[0] ?? null;

  if (s.loadState === 'loading' || s.loadState === 'idle') {
    return (
      <div className="p-5 space-y-4 h-full" data-testid="notes-loading-state">
        <Skeleton className="h-6 w-44" />
        <div className="grid grid-cols-3 gap-4 h-64">
          <Skeleton className="h-full w-full" />
          <Skeleton className="h-full w-full col-span-2" />
        </div>
      </div>
    );
  }

  if (s.loadState === 'error') {
    return (
      <div className="h-full flex items-center justify-center p-6" data-testid="notes-error-state">
        <ErrorState
          title="Could not load notes"
          message={s.loadError ?? 'Notes storage returned an unexpected error.'}
          details={s.loadErrorDetails ?? undefined}
          onRetry={() => void s.load(true)}
        />
      </div>
    );
  }

  const isNarrow = containerWidth < 660;
  const isWide = containerWidth >= 900;
  const isTrulyEmpty = s.folders.length === 0 && s.notes.length === 0;

  return (
    <div ref={rootRef} className="h-full flex flex-col min-h-0" data-testid="notes-window-root">
      <NotesTopBar
        viewMode={s.viewMode}
        saveState={s.saveState}
        saveError={s.saveError}
        onCreateNote={() => {
          s.createNote();
          setMobilePane('editor');
        }}
        onSetViewMode={s.setViewMode}
        onRetrySave={() => void s.flushSave()}
        onExportStageA={() => void handleExportStageA()}
        onImportStageA={(file) => void handleImportStageA(file)}
      />
      {stageAStatus && (
        <div className="px-3 py-1 text-xs text-[var(--text-muted)] shrink-0" data-testid="notes-stagea-status">
          {stageAStatus}
        </div>
      )}

      {isNarrow && s.viewMode === 'list' && !isTrulyEmpty && (
        <div
          data-testid="notes-narrow-tabs"
          className="flex items-center gap-1 px-3 py-1.5 border-b border-[var(--border)] bg-[var(--surface-2)]/60 shrink-0"
        >
          {(['folders', 'list', 'editor'] as const).map((pane) => (
            <button
              key={pane}
              type="button"
              onClick={() => setMobilePane(pane)}
              className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-xs capitalize cursor-pointer ${
                mobilePane === pane
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {pane}
            </button>
          ))}
        </div>
      )}

      {s.conflictNotice && (
        <div
          data-testid="notes-conflict-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--warn)]/40 bg-[var(--warn-soft)] text-xs shrink-0"
        >
          <span className="font-medium text-[var(--heading)]">{s.conflictNotice}</span>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => void s.discardUnsavedAndReload()}>
              Reload latest
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void s.keepLocalChangesOverConflict()}
            >
              Keep my draft
            </Button>
          </div>
        </div>
      )}

      {s.saveState === 'failed' && s.saveError && (
        <div
          data-testid="notes-storage-full-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--danger)]/30 bg-[var(--danger-soft)] text-xs text-[var(--danger)] shrink-0"
        >
          <span>{s.saveError}</span>
          <Button size="sm" variant="secondary" onClick={() => void s.flushSave()}>
            Retry save
          </Button>
        </div>
      )}

      {isTrulyEmpty ? (
        <div
          className="flex-1 flex items-center justify-center p-6"
          data-testid="notes-empty-state"
        >
          <EmptyState
            title="No notes yet"
            description="Create your first note to start organizing folders, [[wikilinks]], and tags."
            actionLabel="Create first note"
            onAction={() => s.createNote()}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {(!isNarrow || mobilePane === 'folders' || s.viewMode === 'folders') && (
            <NotesFolderTree
              folders={s.folders}
              folderFilter={s.folderFilter}
              activeTag={s.activeTag}
              allTags={allTags}
              totalActiveCount={activeNotes.length}
              trashCount={trashCount}
              onSelectFolderFilter={(f) => {
                s.setFolderFilter(f);
                if (isNarrow) setMobilePane('list');
              }}
              onSelectTag={s.setActiveTag}
              onCreateFolder={(name, parentId) => s.createFolder(name, parentId)}
              onRenameFolder={s.renameFolder}
              onDeleteFolder={s.deleteFolder}
              onReorderFolder={s.reorderFolder}
              onDropNoteToFolder={s.moveNoteToFolder}
            />
          )}

          {(!isNarrow || mobilePane === 'list' || s.viewMode === 'folders') && (
            <NotesListPane
              notes={filtered.items}
              allNotes={s.notes}
              folders={s.folders}
              selectedNoteId={selectedNote?.id ?? null}
              selectedNoteIds={s.selectedNoteIds}
              folderFilter={s.folderFilter}
              searchQuery={s.searchQuery}
              sortBy={s.sortBy}
              viewMode={s.viewMode}
              folderPage={s.folderPage}
              listScrollTop={s.listScrollTop}
              onSelectNote={(id) => {
                s.selectNote(id);
                if (isNarrow) setMobilePane('editor');
              }}
              onToggleSelectNote={s.toggleSelectNote}
              onClearMultiSelect={s.clearMultiSelect}
              onSearchChange={s.setSearchQuery}
              onSortChange={s.setSortBy}
              onFolderPageChange={s.setFolderPage}
              onScrollChange={s.setListScrollTop}
              onTogglePin={s.togglePinNote}
              onDuplicateNote={s.duplicateNote}
              onTrashNote={s.trashNote}
              onRestoreNote={s.restoreNote}
              onDeletePermanently={s.deleteNotePermanently}
              onEmptyTrash={s.emptyTrash}
              onBatchTrashSelected={s.batchTrashSelected}
              onBatchMoveSelected={s.batchMoveSelected}
              onRenameFolder={s.renameFolder}
              onDeleteFolder={s.deleteFolder}
              onFocusEditor={() => {
                if (isNarrow) setMobilePane('editor');
                window.requestAnimationFrame(() => textareaRef.current?.focus());
              }}
            />
          )}

          {s.viewMode === 'list' &&
            (!isNarrow || mobilePane === 'editor') &&
            (selectedNote ? (
              <NotesEditorPane
                note={selectedNote}
                allNotes={s.notes}
                folders={s.folders}
                backlinks={backlinks}
                viewMode={s.editorViewMode}
                showBacklinksSidebar={isWide}
                compactEditor={isNarrow}
                textareaRef={textareaRef}
                onChangeViewMode={s.setEditorViewMode}
                onUpdateDraft={s.updateNoteDraft}
                onRenameNote={s.renameNote}
                onTogglePin={s.togglePinNote}
                onTrashNote={s.trashNote}
                onOpenWikilink={s.openWikilinkTarget}
                onSelectSourceNote={(sourceId) => s.selectNote(sourceId)}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-6">
                <EmptyState
                  title="Select or create a note"
                  description="Choose a note from the list or press Ctrl+N to start writing."
                  actionLabel="New note"
                  onAction={() => s.createNote()}
                />
              </div>
            ))}
        </div>
      )}

      <NotesCloseGuardDialog
        open={closePromptOpen}
        dirty={s.dirty}
        saveError={s.saveError}
        onOpenChange={setClosePromptOpen}
        onDiscard={async () => {
          await s.discardUnsavedAndReload();
          setClosePromptOpen(false);
          onRequestClose?.();
        }}
        onSaveAndClose={async () => {
          const saved = await s.flushSave();
          if (saved) {
            setClosePromptOpen(false);
            onRequestClose?.();
          }
        }}
      />
    </div>
  );
}
