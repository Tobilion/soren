import React from 'react';
import { Folder, FolderPlus, Hash, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NoteFolder } from '@/services/notes/notes.types';
import { NotesContextMenu } from './NotesContextMenu';

interface NotesFolderTreeProps {
  folders: NoteFolder[];
  folderFilter: 'all' | 'trash' | string;
  activeTag: string | null;
  allTags: string[];
  totalActiveCount: number;
  trashCount: number;
  onSelectFolderFilter: (filter: 'all' | 'trash' | string) => void;
  onSelectTag: (tag: string | null) => void;
  onCreateFolder: (name: string, parentId?: string | null) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onReorderFolder: (dragFolderId: string, targetFolderId: string) => void;
  onDropNoteToFolder: (noteId: string, folderId: string) => void;
}

export function NotesFolderTree({
  folders,
  folderFilter,
  activeTag,
  allTags,
  totalActiveCount,
  trashCount,
  onSelectFolderFilter,
  onSelectTag,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onReorderFolder,
  onDropNoteToFolder,
}: NotesFolderTreeProps): React.ReactElement {
  const [creatingParentId, setCreatingParentId] = React.useState<string | null | undefined>(
    undefined,
  );
  const [newFolderName, setNewFolderName] = React.useState('');
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState('');
  const [dragOverFolderId, setDragOverFolderId] = React.useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = React.useState<{
    x: number;
    y: number;
    folder: NoteFolder;
    origin: HTMLElement | null;
  } | null>(null);

  const commitCreate = () => {
    const clean = newFolderName.trim();
    if (clean) {
      onCreateFolder(clean, creatingParentId ?? null);
    }
    setNewFolderName('');
    setCreatingParentId(undefined);
  };

  const commitRename = (folderId: string) => {
    const clean = renameDraft.trim();
    if (clean) onRenameFolder(folderId, clean);
    setRenamingId(null);
    setRenameDraft('');
  };

  const renderBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const branch = folders.filter((f) => f.parentId === parentId);
    if (branch.length === 0) return null;
    return branch.map((folder, idx) => {
      const selected = folderFilter === folder.id;
      const isDragTarget = dragOverFolderId === folder.id;
      const prevSibling = idx > 0 ? branch[idx - 1] : null;
      return (
        <div key={folder.id} role="treeitem" aria-selected={selected}>
          <div
            data-testid={`notes-folder-item-${folder.id}`}
            draggable={renamingId !== folder.id}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/soren-folder-id', folder.id);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverFolderId(folder.id);
            }}
            onDragLeave={() => setDragOverFolderId(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverFolderId(null);
              const noteId = e.dataTransfer.getData('text/soren-note-id');
              if (noteId) {
                onDropNoteToFolder(noteId, folder.id);
                return;
              }
              const dragFldId = e.dataTransfer.getData('text/soren-folder-id');
              if (dragFldId && dragFldId !== folder.id) {
                onReorderFolder(dragFldId, folder.id);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxMenu({
                x: e.clientX,
                y: e.clientY,
                folder,
                origin: e.currentTarget.querySelector('button'),
              });
            }}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className={cn(
              'group flex items-center justify-between gap-1 pr-1.5 py-1 rounded-[var(--radius-sm)] text-xs transition-colors',
              selected
                ? 'bg-[var(--accent-soft)] text-[var(--heading)] font-medium'
                : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
              isDragTarget && 'ring-1 ring-[var(--accent)] bg-[var(--accent-soft)]',
            )}
          >
            {renamingId === folder.id ? (
              <input
                type="text"
                autoFocus
                aria-label="Folder name"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onBlur={() => commitRename(folder.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename(folder.id);
                  if (e.key === 'Escape') setRenamingId(null);
                }}
                className="w-full min-w-0 px-1.5 py-0.5 text-xs rounded bg-[var(--surface)] border border-[var(--border-strong)] outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => onSelectFolderFilter(folder.id)}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer py-0.5"
              >
                <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                <span className="truncate">{folder.name}</span>
              </button>
            )}

            <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label={`Add subfolder in ${folder.name}`}
                onClick={() => {
                  setCreatingParentId(folder.id);
                  setNewFolderName('');
                }}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label={`Rename ${folder.name}`}
                onClick={() => {
                  setRenamingId(folder.id);
                  setRenameDraft(folder.name);
                }}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${folder.name}`}
                onClick={() => onDeleteFolder(folder.id)}
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
          {prevSibling && <span className="sr-only" data-prev-folder={prevSibling.id} />}
          {renderBranch(folder.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside
      aria-label="Note folders and tags"
      className="w-full md:w-44 shrink-0 border-r border-[var(--border)] p-2 pb-4 flex flex-col gap-2.5 overflow-y-auto"
    >
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => onSelectFolderFilter('all')}
          className={cn(
            'w-full flex items-center justify-between px-2 py-1.5 rounded-[var(--radius-sm)] text-xs cursor-pointer transition-colors',
            folderFilter === 'all'
              ? 'bg-[var(--accent-soft)] text-[var(--heading)] font-medium'
              : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
          )}
        >
          <span>All Notes</span>
          <span className="tabular-nums text-[var(--text-muted)]">{totalActiveCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFolderFilter('trash')}
          className={cn(
            'w-full flex items-center justify-between px-2 py-1.5 rounded-[var(--radius-sm)] text-xs cursor-pointer transition-colors',
            folderFilter === 'trash'
              ? 'bg-[var(--danger-soft)] text-[var(--danger)] font-medium'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" />
            Trash
          </span>
          <span className="tabular-nums">{trashCount}</span>
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between px-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Folders
          </span>
          <button
            type="button"
            aria-label="New folder"
            onClick={() => {
              setCreatingParentId(null);
              setNewFolderName('');
            }}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {creatingParentId !== undefined && (
          <div className="px-1.5 py-1">
            <input
              type="text"
              autoFocus
              aria-label="New folder name"
              placeholder={creatingParentId ? 'Subfolder name…' : 'Folder name…'}
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onBlur={commitCreate}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitCreate();
                if (e.key === 'Escape') setCreatingParentId(undefined);
              }}
              className="w-full px-2 py-1 text-xs rounded bg-[var(--surface)] border border-[var(--border-strong)] outline-none"
            />
          </div>
        )}

        <div role="tree" aria-label="Note folder hierarchy" className="space-y-0.5">
          {renderBranch(null, 0)}
        </div>
      </div>

      {allTags.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--border)]">
          <div className="flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tags
            </span>
            {activeTag && (
              <button
                type="button"
                onClick={() => onSelectTag(null)}
                className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1 px-1">
            {allTags.map((tag) => {
              const active = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(active ? null : tag)}
                  className={cn(
                    'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[11px] border cursor-pointer transition-colors',
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent'
                      : 'bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]',
                  )}
                >
                  <Hash className="w-2.5 h-2.5" />
                  {tag}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {ctxMenu && (
        <NotesContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          restoreFocusTo={ctxMenu.origin}
          onClose={() => setCtxMenu(null)}
          items={[
            {
              id: 'sub',
              label: 'New subfolder',
              onSelect: () => {
                setCreatingParentId(ctxMenu.folder.id);
                setNewFolderName('');
              },
            },
            {
              id: 'rename',
              label: 'Rename folder',
              onSelect: () => {
                setRenamingId(ctxMenu.folder.id);
                setRenameDraft(ctxMenu.folder.name);
              },
            },
            ...(folders.findIndex((f) => f.id === ctxMenu.folder.id) > 0
              ? [
                  {
                    id: 'moveup',
                    label: 'Move folder up',
                    onSelect: () => {
                      const idx = folders.findIndex((f) => f.id === ctxMenu.folder.id);
                      if (idx > 0) onReorderFolder(ctxMenu.folder.id, folders[idx - 1]!.id);
                    },
                  },
                ]
              : []),
            {
              id: 'delete',
              label: 'Delete folder',
              danger: true,
              onSelect: () => onDeleteFolder(ctxMenu.folder.id),
            },
          ]}
        />
      )}
    </aside>
  );
}
