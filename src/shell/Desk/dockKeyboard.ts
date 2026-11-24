import type { ResolvedDockItem } from './dockStore';

export interface DockKeyEventLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

export type DockKeyAction =
  | { type: 'move-focus'; nextIndex: number }
  | { type: 'open-menu'; itemKey: string }
  | null;

export interface DockMenuActionSpec {
  id: 'open' | 'unpin' | 'hide';
  label: string;
}

export function isDockContextMenuShortcut(e: DockKeyEventLike): boolean {
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === 'ContextMenu') return true;
  return Boolean(e.shiftKey) && (e.key === 'F10' || e.key === 'f10');
}

export function resolveDockKeyAction(opts: {
  event: DockKeyEventLike;
  focusedIndex: number;
  totalButtons: number;
  focusedItemKey?: string | null;
}): DockKeyAction {
  const { event, focusedIndex, totalButtons, focusedItemKey } = opts;
  if (focusedItemKey && isDockContextMenuShortcut(event)) {
    return { type: 'open-menu', itemKey: focusedItemKey };
  }
  if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && totalButtons > 0 && focusedIndex >= 0) {
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    return {
      type: 'move-focus',
      nextIndex: (focusedIndex + delta + totalButtons) % totalButtons,
    };
  }
  return null;
}

export function buildDockItemMenuSpecs(
  item: Pick<ResolvedDockItem, 'kind' | 'isFocused' | 'hidden'>,
): DockMenuActionSpec[] {
  return [
    { id: 'open', label: item.isFocused ? 'Minimize' : 'Open' },
    item.kind === 'tool'
      ? { id: 'unpin', label: 'Unpin from dock' }
      : { id: 'hide', label: item.hidden ? 'Show in dock' : 'Hide from dock' },
  ];
}
