import React from 'react';
import { Download, FilePlus2, FolderKanban, List, RefreshCw, Upload } from 'lucide-react';
import { Badge, Button, Dialog } from '@/ui/primitives';
import type { NotesSaveState, NotesViewMode } from './notesStore';

interface NotesTopBarProps {
  viewMode: NotesViewMode;
  saveState: NotesSaveState;
  saveError: string | null;
  onCreateNote: () => void;
  onSetViewMode: (mode: NotesViewMode) => void;
  onRetrySave: () => void;
  onExportStageA: () => void;
  onImportStageA: (file: File) => void;
}

export function NotesTopBar({
  viewMode,
  saveState,
  saveError,
  onCreateNote,
  onSetViewMode,
  onRetrySave,
  onExportStageA,
  onImportStageA,
}: NotesTopBarProps): React.ReactElement {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border)] shrink-0">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={onCreateNote} data-testid="notes-new-btn">
          <FilePlus2 className="w-3.5 h-3.5" />
          New note
        </Button>

        <Button
          size="sm"
          variant="secondary"
          onClick={onExportStageA}
          data-testid="notes-export-stage-a"
          title="Export a JSON snapshot of all soren:* storage keys (Stage A data)"
        >
          <Download className="w-3.5 h-3.5" />
          Export Stage A
        </Button>

        <Button
          size="sm"
          variant="secondary"
          data-testid="notes-import-stage-a"
          title="Import a Stage A export (non-destructive, idempotent)"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="w-3.5 h-3.5" />
          Import Stage A
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              onImportStageA(file);
              event.target.value = '';
            }
          }}
        />

        <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
          <button
            type="button"
            data-testid="notes-view-list"
            onClick={() => onSetViewMode('list')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[var(--surface)] text-[var(--text)] font-medium shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            List
          </button>
          <button
            type="button"
            data-testid="notes-view-folders"
            onClick={() => onSetViewMode('folders')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] cursor-pointer ${
              viewMode === 'folders'
                ? 'bg-[var(--surface)] text-[var(--text)] font-medium shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            Folders
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Badge
          data-testid="notes-save-status"
          tone={saveState === 'failed' ? 'danger' : saveState === 'saving' ? 'warn' : 'ok'}
        >
          {saveState === 'saving' ? 'Saving…' : saveState === 'failed' ? 'Save failed' : 'Saved'}
        </Badge>
        {saveState === 'failed' && (
          <Button
            size="sm"
            variant="secondary"
            onClick={onRetrySave}
            title={saveError ?? 'Retry save'}
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}

export function NotesCloseGuardDialog({
  open,
  dirty,
  saveError,
  onOpenChange,
  onDiscard,
  onSaveAndClose,
}: {
  open: boolean;
  dirty: boolean;
  saveError: string | null;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => Promise<void>;
  onSaveAndClose: () => Promise<void>;
}): React.ReactElement {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Unsaved note changes"
      description={
        dirty
          ? saveError || 'You have pending or failed autosave changes. Save before closing Notes?'
          : 'Notes finished saving.'
      }
    >
      <div className="flex flex-wrap justify-end gap-2 mt-2">
        <Button size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
          Keep editing
        </Button>
        <Button size="sm" variant="danger" onClick={() => void onDiscard()}>
          Discard &amp; close
        </Button>
        <Button size="sm" variant="primary" onClick={() => void onSaveAndClose()}>
          Save &amp; close
        </Button>
      </div>
    </Dialog>
  );
}
