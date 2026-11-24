import React from 'react';
import { format } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';
import { useThemeStore } from '@/shell/theme/themeStore';
import { FolderCard, resolveFolderArt } from '@/ui/FolderCard';
import { Button } from '@/ui/primitives';

const FOLDERS_PER_PAGE = 4;

interface NotesFoldersOverviewProps {
  folders: NoteFolder[];
  allNotes: NoteItem[];
  folderPage: number;
  onFolderPageChange: (page: number) => void;
  onSelectNote: (noteId: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
}

export function NotesFoldersOverview({
  folders,
  allNotes,
  folderPage,
  onFolderPageChange,
  onSelectNote,
  onRenameFolder,
  onDeleteFolder,
}: NotesFoldersOverviewProps): React.ReactElement {
  const themeId = useThemeStore((s) => s.settings.themeId);
  const animation = useThemeStore((s) => s.settings.animation);
  const glass = useThemeStore((s) => s.settings.glass);
  const reduceTransparency = useThemeStore((s) => s.settings.reduceTransparency);

  const [renamingFolder, setRenamingFolder] = React.useState<{ id: string; name: string } | null>(
    null,
  );

  const tone: 'light' | 'dark' = themeId === 'cream' ? 'light' : 'dark';
  const animationOff = animation === 'off';
  const glassOff = glass === 'off' || reduceTransparency;

  const totalPages = Math.max(1, Math.ceil(folders.length / FOLDERS_PER_PAGE));
  const safePage = Math.min(folderPage, totalPages - 1);
  const pageFolders = folders.slice(
    safePage * FOLDERS_PER_PAGE,
    safePage * FOLDERS_PER_PAGE + FOLDERS_PER_PAGE,
  );

  return (
    <div
      data-testid="notes-folders-overview"
      className="flex-1 min-w-0 p-4 flex flex-col justify-between gap-4 overflow-y-auto"
    >
      {renamingFolder && (
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2">
          <span className="text-xs font-medium text-[var(--text)]">Rename folder:</span>
          <input
            type="text"
            autoFocus
            aria-label="Edit folder name"
            value={renamingFolder.name}
            onChange={(e) => setRenamingFolder({ ...renamingFolder, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renamingFolder.name.trim()) {
                onRenameFolder(renamingFolder.id, renamingFolder.name.trim());
                setRenamingFolder(null);
              } else if (e.key === 'Escape') {
                setRenamingFolder(null);
              }
            }}
            className="flex-1 px-2 py-1 text-xs rounded bg-[var(--surface)] border border-[var(--border)] outline-none"
          />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              if (renamingFolder.name.trim()) {
                onRenameFolder(renamingFolder.id, renamingFolder.name.trim());
              }
              setRenamingFolder(null);
            }}
          >
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRenamingFolder(null)}>
            Cancel
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 place-items-center py-1">
        {pageFolders.map((folder, index) => {
          const folderNotes = allNotes
            .filter((n) => n.trashedAt === null && n.folderId === folder.id)
            .sort((a, b) => b.updatedAt - a.updatedAt);
          const recentSlice = folderNotes.slice(0, 4).map((note) => ({
            name: note.title,
            meta: format(note.updatedAt, 'MMM d'),
          }));
          return (
            <FolderCard
              key={folder.id}
              folderId={folder.id}
              label={folder.name}
              meta={`${folderNotes.length} ${folderNotes.length === 1 ? 'note' : 'notes'}`}
              files={recentSlice}
              tone={tone}
              art={resolveFolderArt(folder.accent)}
              seed={index + 3}
              width={186}
              action="more"
              animationOff={animationOff}
              glassOff={glassOff}
              onRename={() => setRenamingFolder({ id: folder.id, name: folder.name })}
              onDelete={() => onDeleteFolder(folder.id)}
              onFileSelect={(_file, idx) => {
                const chosen = folderNotes[idx];
                if (chosen) onSelectNote(chosen.id);
              }}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
        <span>
          Showing {pageFolders.length} of {folders.length} folders (max {FOLDERS_PER_PAGE} per page)
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={safePage <= 0}
            onClick={() => onFolderPageChange(safePage - 1)}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </Button>
          <span className="tabular-nums px-1">
            {safePage + 1} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={safePage >= totalPages - 1}
            onClick={() => onFolderPageChange(safePage + 1)}
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
