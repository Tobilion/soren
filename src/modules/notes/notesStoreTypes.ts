import type { NoteFolder, NoteFolderAccent, NoteItem } from '@/services/notes/notes.types';
import type { NotesSortMode } from './logic';

export type NotesViewMode = 'list' | 'folders';
export type NotesEditorViewMode = 'split' | 'edit' | 'preview';
export type NotesSaveState = 'saved' | 'saving' | 'failed';
export type NotesLoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface NotesStore {
  folders: NoteFolder[];
  notes: NoteItem[];
  selectedNoteId: string | null;
  selectedNoteIds: string[];
  folderFilter: 'all' | 'trash' | string;
  activeTag: string | null;
  searchQuery: string;
  sortBy: NotesSortMode;
  viewMode: NotesViewMode;
  editorViewMode: NotesEditorViewMode;
  listScrollTop: number;
  folderPage: number;
  loadState: NotesLoadState;
  loadError: string | null;
  loadErrorDetails: string | null;
  saveState: NotesSaveState;
  saveError: string | null;
  dirty: boolean;
  conflictNotice: string | null;
  load: (force?: boolean) => Promise<void>;
  selectNote: (noteId: string | null) => void;
  toggleSelectNote: (
    noteId: string,
    mods: { shiftKey?: boolean; ctrlKey?: boolean },
    visibleIds: string[],
  ) => void;
  clearMultiSelect: () => void;
  setFolderFilter: (filter: 'all' | 'trash' | string) => void;
  setActiveTag: (tag: string | null) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sortBy: NotesSortMode) => void;
  setViewMode: (viewMode: NotesViewMode) => void;
  setEditorViewMode: (mode: NotesEditorViewMode) => void;
  setListScrollTop: (scrollTop: number) => void;
  setFolderPage: (page: number) => void;
  createNote: (options?: { folderId?: string; title?: string; content?: string }) => NoteItem;
  duplicateNote: (noteId: string) => void;
  updateNoteDraft: (
    noteId: string,
    patch: Partial<Pick<NoteItem, 'content' | 'tags' | 'folderId' | 'pinned'>>,
  ) => void;
  renameNote: (noteId: string, desiredTitle: string) => void;
  moveNoteToFolder: (noteId: string, folderId: string) => void;
  batchMoveSelected: (folderId: string) => void;
  togglePinNote: (noteId: string) => void;
  trashNote: (noteId: string) => void;
  batchTrashSelected: () => void;
  restoreNote: (noteId: string) => void;
  deleteNotePermanently: (noteId: string) => void;
  emptyTrash: () => void;
  createFolder: (name: string, parentId?: string | null, accent?: NoteFolderAccent) => NoteFolder;
  renameFolder: (folderId: string, name: string) => void;
  deleteFolder: (folderId: string) => void;
  reorderFolder: (dragFolderId: string, targetFolderId: string) => void;
  openWikilinkTarget: (targetTitle: string) => void;
  flushSave: () => Promise<boolean>;
  discardUnsavedAndReload: () => Promise<void>;
  keepLocalChangesOverConflict: () => Promise<void>;
  startSyncBridges: () => () => void;
  syncSearchProvider: () => void;
}
