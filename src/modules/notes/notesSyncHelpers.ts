import { STORAGE_KEYS } from '@/core/storage';
import { registerFlushHook } from '@/core/windowCloseGuard';
import { getServices } from '@/services';
import type { NoteFolderAccent } from '@/services/notes/notes.types';
import { pushToast } from '@/ui/primitives';
import { nowMs } from '@/core/clock';
import {
  computeDeleteFolderResult,
  computeReorderFolderResult,
  pickInitialSelectedId,
  type PersistedNotesUiState,
} from './logic/notesHelpers';
import { applyTrashIds, buildCreatedFolder } from './logic/notesMutations';
import type { NotesStore } from './notesStoreTypes';

const NOTES_UI_KEY = 'notes.ui.v1';

let uiTimer: ReturnType<typeof setTimeout> | null = null;

export async function loadPersistedNotesUi(): Promise<Partial<PersistedNotesUiState>> {
  const res = await getServices().storage.get<Partial<PersistedNotesUiState>>(NOTES_UI_KEY);
  if (!res.ok || !res.value || typeof res.value !== 'object') return {};
  return res.value;
}

export function schedulePersistNotesUi(snapshot: PersistedNotesUiState): void {
  if (uiTimer) clearTimeout(uiTimer);
  uiTimer = setTimeout(() => {
    uiTimer = null;
    void getServices().storage.set(NOTES_UI_KEY, snapshot);
  }, 180);
}

export function initNotesLifecycleBridges(opts: {
  isDirty: () => boolean;
  hasSaveFailure: () => boolean;
  flushSave: () => Promise<boolean>;
  onExternalStorageChange: () => void;
}): () => void {
  const unwatch =
    getServices().storage.watchKey?.(STORAGE_KEYS.NOTES, () => {
      opts.onExternalStorageChange();
    }) ?? (() => {});

  const unregisterFlush = registerFlushHook(() => {
    if (opts.isDirty()) return opts.flushSave();
  });

  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (opts.isDirty() || opts.hasSaveFailure()) {
      e.preventDefault();
      e.returnValue = '';
    }
  };

  if (typeof window !== 'undefined') window.addEventListener('beforeunload', onBeforeUnload);
  return () => {
    unwatch();
    unregisterFlush();
    if (typeof window !== 'undefined') window.removeEventListener('beforeunload', onBeforeUnload);
  };
}

export function createNotesTrashAndFolderActions(
  set: (partial: Partial<NotesStore> | ((s: NotesStore) => Partial<NotesStore>)) => void,
  get: () => NotesStore,
  persistUi: () => void,
  scheduleAutosave: () => void,
): Pick<
  NotesStore,
  | 'trashNote'
  | 'batchTrashSelected'
  | 'restoreNote'
  | 'deleteNotePermanently'
  | 'emptyTrash'
  | 'createFolder'
  | 'renameFolder'
  | 'deleteFolder'
  | 'reorderFolder'
> {
  return {
    trashNote: (noteId) => {
      const s = get();
      const target = s.notes.find((n) => n.id === noteId);
      const res = applyTrashIds(s.notes, new Set([noteId]), nowMs());
      const nextSelected = s.selectedNoteId === noteId ? res.nextSelectedId : s.selectedNoteId;
      set({
        notes: res.notes,
        selectedNoteId: nextSelected,
        selectedNoteIds: nextSelected ? [nextSelected] : [],
      });
      persistUi();
      scheduleAutosave();
      pushToast({
        title: target ? `Moved "${target.title}" to Trash` : 'Moved note to Trash',
        description: 'Recoverable for 30 days.',
        tone: 'info',
        source: 'notes',
        actionLabel: 'Undo',
        onAction: () => get().restoreNote(noteId),
      });
    },

    batchTrashSelected: () => {
      const ids = [...get().selectedNoteIds];
      if (ids.length === 0) return;
      if (ids.length === 1) {
        get().trashNote(ids[0]!);
        return;
      }
      const res = applyTrashIds(get().notes, new Set(ids), nowMs());
      set({
        notes: res.notes,
        selectedNoteId: res.nextSelectedId,
        selectedNoteIds: res.nextSelectedId ? [res.nextSelectedId] : [],
      });
      persistUi();
      scheduleAutosave();
      pushToast({
        title: `Moved ${ids.length} notes to Trash`,
        tone: 'info',
        source: 'notes',
        actionLabel: 'Undo',
        onAction: () => {
          for (const id of ids) get().restoreNote(id);
        },
      });
    },

    restoreNote: (noteId) => {
      const now = nowMs();
      set((s) => ({
        notes: s.notes.map((n) =>
          n.id === noteId ? { ...n, trashedAt: null, updatedAt: now } : n,
        ),
        selectedNoteId: noteId,
        selectedNoteIds: [noteId],
        folderFilter: 'all',
      }));
      persistUi();
      scheduleAutosave();
      pushToast({ title: 'Note restored from Trash', tone: 'ok', source: 'notes' });
    },

    deleteNotePermanently: (noteId) => {
      const s = get();
      const updated = s.notes.filter((n) => n.id !== noteId);
      const nextSelected =
        s.selectedNoteId === noteId ? (updated[0]?.id ?? null) : s.selectedNoteId;
      set({
        notes: updated,
        selectedNoteId: nextSelected,
        selectedNoteIds: nextSelected ? [nextSelected] : [],
      });
      persistUi();
      scheduleAutosave();
    },

    emptyTrash: () => {
      set((s) => {
        const nextId =
          s.folderFilter === 'trash' ? null : pickInitialSelectedId(s.notes, s.selectedNoteId);
        return {
          notes: s.notes.filter((n) => n.trashedAt === null),
          selectedNoteId: nextId,
          selectedNoteIds: nextId ? [nextId] : [],
        };
      });
      persistUi();
      scheduleAutosave();
    },

    createFolder: (name, parentId = null, accent: NoteFolderAccent = 'aurora') => {
      const folder = buildCreatedFolder(name, parentId, accent, nowMs());
      set((s) => ({ folders: [...s.folders, folder] }));
      scheduleAutosave();
      return folder;
    },

    renameFolder: (folderId, name) => {
      const clean = name.trim();
      if (!clean) return;
      set((s) => ({
        folders: s.folders.map((f) => (f.id === folderId ? { ...f, name: clean } : f)),
      }));
      scheduleAutosave();
    },

    deleteFolder: (folderId) => {
      const s = get();
      const next = computeDeleteFolderResult(s.folders, s.notes, folderId, nowMs());
      if (!next) return;
      set({
        folders: next.folders,
        notes: next.notes,
        folderFilter: s.folderFilter === folderId ? 'all' : s.folderFilter,
      });
      scheduleAutosave();
    },

    reorderFolder: (dragFolderId, targetFolderId) => {
      const next = computeReorderFolderResult(get().folders, dragFolderId, targetFolderId);
      if (next === get().folders) return;
      set({ folders: next });
      scheduleAutosave();
    },
  };
}
