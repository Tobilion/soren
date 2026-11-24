import { create } from 'zustand';
import { nowMs } from '@/core/clock';
import { searchIndex } from '@/core/search/searchIndex';
import { getServices } from '@/services';
import type { NotesSnapshot } from '@/services/notes/notes.types';
import { pushToast } from '@/ui/primitives';
import { filterAndSortNotes, renameNoteAndFixLinks } from './logic';
import {
  buildCreatedNote,
  buildDuplicatedNote,
  createLiveNotesSearchProvider,
  pickInitialSelectedId,
  purgeExpiredTrash,
} from './logic/notesHelpers';
import {
  applyDraftPatch,
  computeToggleSelectIds,
  findNoteByWikilinkTitle,
} from './logic/notesMutations';
import type {
  NotesEditorViewMode,
  NotesLoadState,
  NotesSaveState,
  NotesStore,
  NotesViewMode,
} from './notesStoreTypes';
import {
  createNotesTrashAndFolderActions,
  initNotesLifecycleBridges,
  loadPersistedNotesUi,
  schedulePersistNotesUi,
} from './notesSyncHelpers';

export type { NotesEditorViewMode, NotesLoadState, NotesSaveState, NotesViewMode };

const AUTOSAVE_DEBOUNCE_MS = 450;

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
function clearAutosaveTimer(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export const useNotesStore = create<NotesStore>((set, get) => {
  const persistUi = () => {
    const s = get();
    schedulePersistNotesUi({
      selectedNoteId: s.selectedNoteId,
      folderFilter: s.folderFilter,
      activeTag: s.activeTag,
      sortBy: s.sortBy,
      viewMode: s.viewMode,
      editorViewMode: s.editorViewMode,
      listScrollTop: s.listScrollTop,
    });
  };

  const persistSnapshot = async (): Promise<boolean> => {
    const state = get();
    const snapshot: NotesSnapshot = { version: 1, folders: state.folders, notes: state.notes };
    set({ saveState: 'saving', saveError: null });
    const res = await getServices().notes.saveAll(snapshot);
    if (!res.ok) {
      set({ saveState: 'failed', saveError: res.error.message, dirty: true });
      return false;
    }
    set({ saveState: 'saved', saveError: null, dirty: false, conflictNotice: null });
    get().syncSearchProvider();
    return true;
  };

  const scheduleAutosave = () => {
    clearAutosaveTimer();
    set({ saveState: 'saving', saveError: null, dirty: true });
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void persistSnapshot();
    }, AUTOSAVE_DEBOUNCE_MS);
  };

  return {
    folders: [],
    notes: [],
    selectedNoteId: null,
    selectedNoteIds: [],
    folderFilter: 'all',
    activeTag: null,
    searchQuery: '',
    sortBy: 'updated',
    viewMode: 'list',
    editorViewMode: 'split',
    listScrollTop: 0,
    folderPage: 0,
    loadState: 'idle',
    loadError: null,
    loadErrorDetails: null,
    saveState: 'saved',
    saveError: null,
    dirty: false,
    conflictNotice: null,

    syncSearchProvider: () => {
      searchIndex.registerProvider(
        createLiveNotesSearchProvider(() => get().notes, get().selectNote),
      );
    },

    load: async (force = false) => {
      if (!force && get().loadState === 'loading') return;
      clearAutosaveTimer();
      set({ loadState: 'loading', loadError: null, loadErrorDetails: null });
      const [res, ui] = await Promise.all([
        getServices().notes.loadAll(),
        get().loadState === 'idle'
          ? loadPersistedNotesUi()
          : Promise.resolve({} as Awaited<ReturnType<typeof loadPersistedNotesUi>>),
      ]);
      if (!res.ok) {
        set({
          loadState: 'error',
          loadError: res.error.message,
          loadErrorDetails: res.error.details ?? res.error.code,
        });
        return;
      }
      const cleanedNotes = purgeExpiredTrash(res.value.notes, nowMs());
      const nextSelected = pickInitialSelectedId(
        cleanedNotes,
        ui.selectedNoteId ?? get().selectedNoteId,
      );
      set({
        folders: res.value.folders,
        notes: cleanedNotes,
        selectedNoteId: nextSelected,
        selectedNoteIds: nextSelected ? [nextSelected] : [],
        folderFilter: ui.folderFilter ?? get().folderFilter,
        activeTag: ui.activeTag !== undefined ? ui.activeTag : get().activeTag,
        sortBy: ui.sortBy ?? get().sortBy,
        viewMode: ui.viewMode ?? get().viewMode,
        editorViewMode: ui.editorViewMode ?? get().editorViewMode,
        listScrollTop: ui.listScrollTop ?? get().listScrollTop,
        loadState: 'ready',
        loadError: null,
        loadErrorDetails: null,
        saveState: 'saved',
        saveError: null,
        dirty: false,
        conflictNotice: null,
      });
      get().syncSearchProvider();
    },

    selectNote: (noteId) => {
      set({ selectedNoteId: noteId, selectedNoteIds: noteId ? [noteId] : [], viewMode: 'list' });
      persistUi();
    },

    toggleSelectNote: (noteId, mods, visibleIds) => {
      const nextIds = computeToggleSelectIds(
        get().selectedNoteId,
        get().selectedNoteIds,
        noteId,
        mods,
        visibleIds,
      );
      set({ selectedNoteId: noteId, selectedNoteIds: nextIds, viewMode: 'list' });
      persistUi();
    },

    clearMultiSelect: () => {
      const id = get().selectedNoteId;
      set({ selectedNoteIds: id ? [id] : [] });
    },

    setFolderFilter: (folderFilter) => {
      const s = get();
      const filtered = filterAndSortNotes(s.notes, {
        folderFilter,
        folders: s.folders,
        activeTag: s.activeTag,
        query: s.searchQuery,
        sortBy: s.sortBy,
      }).items;
      const nextId = filtered.some((n) => n.id === s.selectedNoteId)
        ? s.selectedNoteId
        : (filtered[0]?.id ?? null);
      set({ folderFilter, selectedNoteId: nextId, selectedNoteIds: nextId ? [nextId] : [] });
      persistUi();
    },

    setActiveTag: (activeTag) => {
      set({ activeTag });
      persistUi();
    },
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setSortBy: (sortBy) => {
      set({ sortBy });
      persistUi();
    },
    setViewMode: (viewMode) => {
      set({ viewMode });
      persistUi();
    },
    setEditorViewMode: (editorViewMode) => {
      set({ editorViewMode });
      persistUi();
    },
    setListScrollTop: (listScrollTop) => {
      set({ listScrollTop });
      persistUi();
    },
    setFolderPage: (folderPage) => set({ folderPage: Math.max(0, folderPage) }),

    createNote: (options) => {
      const s = get();
      const { folders, created } = buildCreatedNote(
        s.folders,
        s.notes,
        s.folderFilter,
        nowMs(),
        options,
      );
      set({
        folders,
        notes: [created, ...s.notes],
        selectedNoteId: created.id,
        selectedNoteIds: [created.id],
        folderFilter: s.folderFilter === 'trash' ? 'all' : s.folderFilter,
        viewMode: 'list',
      });
      persistUi();
      scheduleAutosave();
      return created;
    },

    duplicateNote: (noteId) => {
      const dup = buildDuplicatedNote(get().notes, noteId, nowMs());
      if (!dup) return;
      set((s) => ({
        notes: [dup, ...s.notes],
        selectedNoteId: dup.id,
        selectedNoteIds: [dup.id],
      }));
      persistUi();
      scheduleAutosave();
      pushToast({ title: `Duplicated as "${dup.title}"`, tone: 'info', source: 'notes' });
    },

    updateNoteDraft: (noteId, patch) => {
      set((s) => ({ notes: applyDraftPatch(s.notes, noteId, patch, nowMs()) }));
      scheduleAutosave();
    },

    renameNote: (noteId, desiredTitle) => {
      const s = get();
      const res = renameNoteAndFixLinks(s.notes, noteId, desiredTitle, nowMs());
      if (res.notes === s.notes) return;
      set({ notes: res.notes });
      scheduleAutosave();
      if (res.rewrittenCount > 0) {
        pushToast({
          title: `Renamed to "${res.finalTitle}"`,
          description: `Updated ${res.rewrittenCount} linked reference${res.rewrittenCount === 1 ? '' : 's'}.`,
          tone: 'ok',
          source: 'notes',
        });
      }
    },

    moveNoteToFolder: (noteId, folderId) => {
      const now = nowMs();
      set((s) => ({
        notes: s.notes.map((n) =>
          n.id === noteId ? { ...n, folderId, trashedAt: null, updatedAt: now } : n,
        ),
      }));
      scheduleAutosave();
      pushToast({ title: 'Note moved to folder', tone: 'info', source: 'notes' });
    },

    batchMoveSelected: (folderId) => {
      const ids = new Set(get().selectedNoteIds);
      if (ids.size === 0) return;
      const now = nowMs();
      set((s) => ({
        notes: s.notes.map((n) =>
          ids.has(n.id) ? { ...n, folderId, trashedAt: null, updatedAt: now } : n,
        ),
      }));
      scheduleAutosave();
      pushToast({
        title: `Moved ${ids.size} note${ids.size === 1 ? '' : 's'} to folder`,
        tone: 'info',
        source: 'notes',
      });
    },

    togglePinNote: (noteId) => {
      const now = nowMs();
      set((s) => ({
        notes: s.notes.map((n) =>
          n.id === noteId ? { ...n, pinned: !n.pinned, updatedAt: now } : n,
        ),
      }));
      scheduleAutosave();
    },

    ...createNotesTrashAndFolderActions(set, get, persistUi, scheduleAutosave),

    openWikilinkTarget: (targetTitle) => {
      const match = findNoteByWikilinkTitle(get().notes, targetTitle);
      if (match) {
        set({
          selectedNoteId: match.id,
          selectedNoteIds: [match.id],
          folderFilter: 'all',
          viewMode: 'list',
        });
        persistUi();
        return;
      }
      const created = get().createNote({ title: targetTitle });
      pushToast({ title: `Created linked note "${created.title}"`, tone: 'info', source: 'notes' });
    },

    flushSave: async () => {
      clearAutosaveTimer();
      return persistSnapshot();
    },

    discardUnsavedAndReload: async () => {
      clearAutosaveTimer();
      set({ conflictNotice: null });
      await get().load(true);
    },

    keepLocalChangesOverConflict: async () => {
      set({ conflictNotice: null });
      await get().flushSave();
    },

    startSyncBridges: () =>
      initNotesLifecycleBridges({
        isDirty: () => get().dirty,
        hasSaveFailure: () => get().saveState === 'failed',
        flushSave: () => get().flushSave(),
        onExternalStorageChange: () => {
          if (get().dirty || debounceTimer !== null) {
            set({
              conflictNotice: 'Updated in another tab. Reload latest or Keep your local edits.',
            });
            return;
          }
          void get().load(true);
        },
      }),
  };
});
