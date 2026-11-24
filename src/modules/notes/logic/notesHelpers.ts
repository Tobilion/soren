import type { SearchProvider } from '@/contract';
import { eventBus } from '@/core/eventBus';
import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import { buildNoteSnippet } from './markdown';
import { dedupeNoteTitle, extractTags } from './wikilinks';

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function purgeExpiredTrash(notes: NoteItem[], now: number): NoteItem[] {
  return notes.filter((n) => n.trashedAt === null || now - n.trashedAt < THIRTY_DAYS_MS);
}

export function pickInitialSelectedId(notes: NoteItem[], currentId: string | null): string | null {
  if (currentId && notes.some((n) => n.id === currentId && n.trashedAt === null)) {
    return currentId;
  }
  const active = notes.filter((n) => n.trashedAt === null);
  if (active.length === 0) return null;
  const sorted = [...active].sort((a, b) =>
    a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.updatedAt - a.updatedAt,
  );
  return sorted[0]?.id ?? null;
}

export function createLiveNotesSearchProvider(
  getNotes: () => NoteItem[],
  selectNote: (id: string) => void,
): SearchProvider {
  return {
    id: 'notes-live',
    group: 'note',
    async *index() {
      const snapshot = getNotes().filter((n) => n.trashedAt === null);
      for (const note of snapshot) {
        yield {
          id: `live-note-${note.id}`,
          group: 'note',
          title: note.title,
          subtitle: `Notes · ${note.tags.map((t) => `#${t}`).join(' ') || buildNoteSnippet(note.content, 48)}`,
          keywords: [note.title.toLowerCase(), ...note.tags],
          body: note.content.slice(0, 180),
          icon: 'notes',
          onOpen: () => {
            selectNote(note.id);
            eventBus.emit('window.open', { appId: 'notes' });
            eventBus.emit('notes.openNote', { noteId: note.id });
          },
        };
      }
    },
  };
}

export function buildCreatedNote(
  folders: NoteFolder[],
  notes: NoteItem[],
  folderFilter: string,
  now: number,
  options?: { folderId?: string; title?: string; content?: string },
): { folders: NoteFolder[]; created: NoteItem } {
  const fallbackFolderId =
    options?.folderId ??
    (folderFilter !== 'all' && folderFilter !== 'trash'
      ? folderFilter
      : (folders[0]?.id ?? 'fld-courses'));

  const nextFolders = folders.some((f) => f.id === fallbackFolderId)
    ? folders
    : [
        ...folders,
        {
          id: fallbackFolderId,
          name: 'General',
          parentId: null,
          accent: 'aurora' as const,
          createdAt: now,
        },
      ];

  const title = dedupeNoteTitle(options?.title ?? 'Untitled note', notes);
  const body = options?.content ?? `# ${title}\n\n`;
  const created: NoteItem = {
    id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
    folderId: fallbackFolderId,
    title,
    content: body,
    tags: extractTags(body),
    pinned: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  return { folders: nextFolders, created };
}

export function computeDeleteFolderResult(
  folders: NoteFolder[],
  notes: NoteItem[],
  folderId: string,
  now: number,
): { folders: NoteFolder[]; notes: NoteItem[] } | null {
  const target = folders.find((f) => f.id === folderId);
  if (!target) return null;
  let remaining = folders.filter((f) => f.id !== folderId);
  if (remaining.length === 0) {
    remaining = [
      { id: 'fld-general', name: 'General', parentId: null, accent: 'aurora', createdAt: now },
    ];
  }
  const fallbackId = target.parentId ?? remaining[0]!.id;
  return {
    folders: remaining.map((f) =>
      f.parentId === folderId ? { ...f, parentId: target.parentId } : f,
    ),
    notes: notes.map((n) => (n.folderId === folderId ? { ...n, folderId: fallbackId } : n)),
  };
}

export function computeReorderFolderResult(
  folders: NoteFolder[],
  dragFolderId: string,
  targetFolderId: string,
): NoteFolder[] {
  if (dragFolderId === targetFolderId) return folders;
  const dragIdx = folders.findIndex((f) => f.id === dragFolderId);
  const targetIdx = folders.findIndex((f) => f.id === targetFolderId);
  if (dragIdx === -1 || targetIdx === -1) return folders;

  const dragged = folders[dragIdx]!;
  const target = folders[targetIdx]!;
  const updated = [...folders];
  updated.splice(dragIdx, 1);
  const insertAt = updated.findIndex((f) => f.id === targetFolderId);
  if (insertAt === -1) return folders;
  updated.splice(insertAt, 0, { ...dragged, parentId: target.parentId });
  return updated;
}

export function buildDuplicatedNote(
  notes: NoteItem[],
  noteId: string,
  now: number,
): NoteItem | null {
  const source = notes.find((n) => n.id === noteId);
  if (!source) return null;
  const title = dedupeNoteTitle(source.title, notes);
  return {
    ...source,
    id: `note-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    pinned: false,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export interface PersistedNotesUiState {
  selectedNoteId: string | null;
  folderFilter: 'all' | 'trash' | string;
  activeTag: string | null;
  sortBy: 'updated' | 'title';
  viewMode: 'list' | 'folders';
  editorViewMode: 'split' | 'edit' | 'preview';
  listScrollTop: number;
}
