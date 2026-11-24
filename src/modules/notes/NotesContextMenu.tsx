import React from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  danger?: boolean;
  onSelect: () => void;
}

interface NotesContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
}

export function NotesContextMenu({
  x,
  y,
  items,
  onClose,
  restoreFocusTo,
}: NotesContextMenuProps): React.ReactElement {
  const menuRef = React.useRef<HTMLDivElement>(null);

  const closeAndRestore = React.useCallback(() => {
    onClose();
    if (restoreFocusTo && restoreFocusTo.isConnected) {
      window.requestAnimationFrame(() => restoreFocusTo.focus());
    }
  }, [onClose, restoreFocusTo]);

  React.useEffect(() => {
    const firstBtn = menuRef.current?.querySelector<HTMLButtonElement>('button');
    firstBtn?.focus();

    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeAndRestore();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAndRestore();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [closeAndRestore]);

  const left = typeof window !== 'undefined' ? Math.min(x, window.innerWidth - 190) : x;
  const top = typeof window !== 'undefined' ? Math.min(y, window.innerHeight - 200) : y;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Context actions"
      data-testid="notes-context-menu"
      style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
      className="fixed z-[var(--z-popover)] w-44 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] p-1 space-y-0.5"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          onClick={() => {
            item.onSelect();
            closeAndRestore();
          }}
          className={`w-full text-left px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] cursor-pointer transition-colors ${
            item.danger
              ? 'text-[var(--danger)] hover:bg-[var(--danger-soft)]'
              : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
