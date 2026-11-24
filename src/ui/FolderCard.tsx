import React from 'react';
import { cn } from '@/lib/utils';
import GlassFolder, {
  type ArtPreset,
  type FolderArt,
  type FolderFile,
  type FolderMenuItem,
} from '@/vendor/glass-folder-cards';

export interface FolderCardProps {
  folderId?: string;
  label: string;
  meta?: string;
  files: FolderFile[];
  tone: 'light' | 'dark';
  art?: FolderArt;
  seed?: number;
  width?: number;
  action?: 'add' | 'more' | 'none';
  animationOff?: boolean;
  glassOff?: boolean;
  menu?: FolderMenuItem[];
  onRename?: () => void;
  onDelete?: () => void;
  onAddFile?: () => void;
  onFileSelect?: (file: FolderFile, index: number) => void;
  className?: string;
}

const VALID_PRESETS = new Set<ArtPreset>(['aurora', 'ember', 'dusk', 'glacier', 'verdant']);

export function resolveFolderArt(accent?: string): FolderArt {
  if (!accent || accent === 'none') return 'none';
  if (VALID_PRESETS.has(accent as ArtPreset)) return accent as ArtPreset;
  return 'aurora';
}

export function FolderCard({
  folderId,
  label,
  meta,
  files,
  tone,
  art = 'aurora',
  seed = 3,
  width = 236,
  action = 'more',
  animationOff = false,
  glassOff = false,
  menu,
  onRename,
  onDelete,
  onAddFile,
  onFileSelect,
  className,
}: FolderCardProps): React.ReactElement {
  const cappedFiles = files.slice(0, 4);
  const fileSig = cappedFiles.map((f) => `${f.name}:${f.meta ?? ''}`).join('|');

  const computedMenu: FolderMenuItem[] = React.useMemo(() => {
    if (menu && menu.length > 0) return menu;
    const items: FolderMenuItem[] = [];
    if (onRename) {
      items.push({ label: 'Rename folder', onSelect: onRename });
    }
    if (onDelete) {
      items.push({ label: 'Delete folder', danger: true, onSelect: onDelete });
    }
    return items;
  }, [menu, onRename, onDelete]);

  return (
    <div
      data-testid={folderId ? `folder-card-${folderId}` : 'folder-card'}
      data-motion={animationOff ? 'off' : undefined}
      data-glass-off={glassOff ? 'true' : undefined}
      className={cn('inline-flex flex-col items-center select-none', className)}
    >
      <GlassFolder
        key={`${folderId ?? label}:${label}:${fileSig}`}
        label={label}
        meta={meta}
        tone={tone}
        art={art}
        seed={seed}
        files={cappedFiles}
        width={width}
        action={action}
        appear={!animationOff}
        menu={computedMenu}
        onAdd={
          onAddFile
            ? () => {
                onAddFile();
              }
            : undefined
        }
        onFileSelect={onFileSelect}
      />
    </div>
  );
}
