import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import { collectDescendantFolderIds } from './wikilinks';

export type NotesSortMode = 'updated' | 'title';

export interface FilterNotesOptions {
  folderFilter: 'all' | 'trash' | string;
  folders: NoteFolder[];
  activeTag: string | null;
  query: string;
  sortBy: NotesSortMode;
}

export interface FilterNotesResult {
  items: NoteItem[];
  elapsedMs: number;
}

export function filterAndSortNotes(
  notes: NoteItem[],
  options: FilterNotesOptions,
): FilterNotesResult {
  const t0 = performance.now();
  const q = options.query.trim().toLowerCase();
  const isTrash = options.folderFilter === 'trash';

  const allowedFolders =
    !isTrash && options.folderFilter !== 'all'
      ? collectDescendantFolderIds(options.folders, options.folderFilter)
      : null;

  const filtered = notes.filter((note) => {
    if (isTrash) {
      if (note.trashedAt === null) return false;
    } else {
      if (note.trashedAt !== null) return false;
      if (allowedFolders && !allowedFolders.has(note.folderId)) return false;
    }

    if (options.activeTag && !note.tags.includes(options.activeTag.toLowerCase())) {
      return false;
    }

    if (!q) return true;
    if (note.title.toLowerCase().includes(q)) return true;
    if (note.tags.some((tag) => tag.toLowerCase().includes(q))) return true;
    return note.content.toLowerCase().includes(q);
  });

  filtered.sort((a, b) => {
    if (!isTrash && a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    if (options.sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    return b.updatedAt - a.updatedAt;
  });

  return {
    items: filtered,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}

export function generateBenchmarkNotesCorpus(count = 500): NoteItem[] {
  const courses = ['CSC 301', 'CSC 311', 'ENG 204', 'GEC 210', 'MAT 221'];
  const subjects = [
    'AVL trees and balance invariants',
    'Dijkstra shortest path proof',
    'SQLite offline WAL queue',
    'NetPulse Lagos ISP latency check',
    'Oja checkout state recovery',
  ];
  const base = 1_760_000_000_000;
  return Array.from({ length: count }, (_, idx) => {
    const course = courses[idx % courses.length]!;
    const topic = subjects[idx % subjects.length]!;
    return {
      id: `bench-note-${idx + 1}`,
      folderId: idx % 2 === 0 ? 'fld-courses' : 'fld-projects',
      title: `${course}: ${topic} #${idx + 1}`,
      tags: [course.toLowerCase().replace(/\s+/g, ''), idx % 10 === 0 ? 'benchmark' : 'lecture'],
      pinned: idx < 3,
      trashedAt: null,
      createdAt: base - idx * 60_000,
      updatedAt: base - idx * 10_000,
      content: `# ${course}: ${topic} #${idx + 1}\n\nSummary body mentioning [[AVL rotations]] and packet RTT in Lagos.\n\n#lecture`,
    };
  });
}
