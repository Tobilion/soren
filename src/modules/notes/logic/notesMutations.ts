import type { NoteFolder, NoteFolderAccent, NoteItem } from '@/services/notes/notes.types';
import { pickInitialSelectedId } from './notesHelpers';
import { extractTags } from './wikilinks';

export function computeToggleSelectIds(
  selectedNoteId: string | null,
  selectedNoteIds: string[],
  targetId: string,
  mods: { shiftKey?: boolean; ctrlKey?: boolean },
  visibleIds: string[],
): string[] {
  if (mods.shiftKey && selectedNoteId && visibleIds.length > 0) {
    const a = visibleIds.indexOf(selectedNoteId);
    const b = visibleIds.indexOf(targetId);
    if (a !== -1 && b !== -1) {
      const [start, end] = a <= b ? [a, b] : [b, a];
      return visibleIds.slice(start, end + 1);
    }
  }
  if (mods.ctrlKey) {
    const exists = selectedNoteIds.includes(targetId);
    const nextIds = exists
      ? selectedNoteIds.filter((id) => id !== targetId)
      : [...selectedNoteIds, targetId];
    return nextIds.length > 0 ? nextIds : [targetId];
  }
  return [targetId];
}

export function applyDraftPatch(
  notes: NoteItem[],
  noteId: string,
  patch: Partial<Pick<NoteItem, 'content' | 'tags' | 'folderId' | 'pinned'>>,
  now: number,
): NoteItem[] {
  return notes.map((note) => {
    if (note.id !== noteId) return note;
    const nextContent = patch.content ?? note.content;
    const nextTags =
      patch.tags ??
      (patch.content !== undefined
        ? Array.from(new Set([...note.tags, ...extractTags(nextContent)]))
        : note.tags);
    return { ...note, ...patch, content: nextContent, tags: nextTags, updatedAt: now };
  });
}

export function applyTrashIds(
  notes: NoteItem[],
  ids: Set<string>,
  now: number,
): { notes: NoteItem[]; nextSelectedId: string | null } {
  const updated = notes.map((n) =>
    ids.has(n.id) ? { ...n, trashedAt: now, pinned: false, updatedAt: now } : n,
  );
  return {
    notes: updated,
    nextSelectedId: pickInitialSelectedId(updated, null),
  };
}

export function buildCreatedFolder(
  name: string,
  parentId: string | null,
  accent: NoteFolderAccent,
  now: number,
): NoteFolder {
  return {
    id: `fld-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'New Folder',
    parentId,
    accent,
    createdAt: now,
  };
}

export function findNoteByWikilinkTitle(notes: NoteItem[], targetTitle: string): NoteItem | null {
  const key = targetTitle.trim().replace(/\s+/g, ' ').toLowerCase();
  return (
    notes.find(
      (n) => n.trashedAt === null && n.title.trim().replace(/\s+/g, ' ').toLowerCase() === key,
    ) ?? null
  );
}
