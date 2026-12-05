import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { eventBus } from '@/core/eventBus';
import { cn } from '@/lib/utils';
import { SOREN_MARK_SVG } from '@/shell/brand/soren-mark.svg';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { AppIcon } from '@/ui/icons';
import { effectiveAnimationLevel } from '@/ui/motion';
import { Menu, Tooltip } from '@/ui/primitives';
import {
  buildDockItemMenuSpecs,
  isDockContextMenuShortcut,
  resolveDockKeyAction,
} from './dockKeyboard';
import { computeDockLayout, useDockStore, type ResolvedDockItem } from './dockStore';

export function Dock(): React.ReactElement | null {
  const entries = useDockStore((s) => s.entries);
  const visibility = useDockStore((s) => s.visibility);
  const unpinTool = useDockStore((s) => s.unpinTool);
  const toggleHidden = useDockStore((s) => s.toggleHidden);

  const windows = useLayoutStore((s) => s.windows);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);
  const focusedWindowId = useLayoutStore((s) => s.focusedWindowId);
  const openApp = useLayoutStore((s) => s.openApp);
  const minimizeWindow = useLayoutStore((s) => s.minimizeWindow);
  const animation = effectiveAnimationLevel(useThemeStore((s) => s.settings.animation));
  const homeShortcut = useShortcutStore((s) => s.getCombo('home.show'));

  const [overflowOpen, setOverflowOpen] = React.useState(false);
  const [openMenuKey, setOpenMenuKey] = React.useState<string | null>(null);
  const [revealed, setRevealed] = React.useState(false);
  const hideTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRef = React.useRef<HTMLDivElement | null>(null);

  const autoHide = visibility === 'auto-hide';

  const clearHideTimer = React.useCallback(() => {
    if (hideTimerRef.current !== null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const revealDock = React.useCallback(() => {
    clearHideTimer();
    setRevealed(true);
  }, [clearHideTimer]);

  const scheduleHideDock = React.useCallback(() => {
    // Keep the Dock visible while one of its portalled menus is open.
    if (openMenuKey !== null || overflowOpen) return;
    clearHideTimer();
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      setRevealed(false);
    }, 220);
  }, [clearHideTimer, openMenuKey, overflowOpen]);

  React.useEffect(() => clearHideTimer, [clearHideTimer]);

  const handleDockBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (!autoHide) return;
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    scheduleHideDock();
  };

  const workspaceWindows = windows.filter((w) => w.workspaceId === activeWorkspaceId);
  const visibleWorkspaceWindows = workspaceWindows.filter((w) => !w.minimized);
  const isHomeActive = visibleWorkspaceWindows.length === 0;

  const { visible, overflow } = React.useMemo(
    () =>
      computeDockLayout({
        entries,
        openWindows: workspaceWindows,
        focusedWindowId,
      }),
    [entries, workspaceWindows, focusedWindowId],
  );

  const activateItem = (item: ResolvedDockItem) => {
    if (item.isFocused && item.windowId) {
      minimizeWindow(item.windowId);
      return;
    }
    if (item.kind === 'tool') {
      openApp('toolbox', item.id);
    } else {
      openApp(item.id);
    }
  };

  const handleDockKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(navRef.current?.querySelectorAll<HTMLButtonElement>('button[data-dock-btn="true"]') ?? []);
    const activeEl = document.activeElement as HTMLButtonElement | null;
    const idx = buttons.indexOf(activeEl as HTMLButtonElement);
    const focusedItemKey = activeEl?.dataset.dockKey ?? null;
    const action = resolveDockKeyAction({
      event: e,
      focusedIndex: idx,
      totalButtons: buttons.length,
      focusedItemKey,
    });
    if (!action) return;
    e.preventDefault();
    if (action.type === 'open-menu') {
      setOpenMenuKey(action.itemKey);
      return;
    }
    buttons[action.nextIndex]?.focus();
  };

  if (visibility === 'hidden') return null;

  return (
    <>
      {autoHide && (
        <div
          aria-hidden="true"
          data-testid="dock-hover-zone"
          onPointerEnter={revealDock}
          className="fixed bottom-0 left-0 right-0 h-2 z-[var(--z-dock)]"
        />
      )}
      <nav
        aria-label="Application dock"
        data-testid="soren-dock"
        data-dock-visibility={visibility}
        data-dock-revealed={autoHide ? String(revealed) : 'true'}
        onPointerEnter={autoHide ? revealDock : undefined}
        onPointerLeave={autoHide ? scheduleHideDock : undefined}
        onFocus={autoHide ? revealDock : undefined}
        onBlur={autoHide ? handleDockBlur : undefined}
        className={cn(
          'fixed bottom-4 left-1/2 -translate-x-1/2 z-[var(--z-dock)]',
          autoHide && 'soren-dock-motion',
          autoHide && !revealed && 'translate-y-[calc(100%+1rem)]',
        )}
      >
        <div
          ref={navRef}
          onKeyDown={handleDockKeyDown}
          className="soren-dock-surface relative flex items-center gap-1.5 px-2.5 py-2 rounded-[var(--radius-xl)]"
        >
          {/* First position: Home (Soren glyph, locked first) */}
          <Tooltip content={`Home (${homeShortcut})`} side="top">
            <button
              type="button"
              data-dock-btn="true"
              data-dock-app="home"
              aria-label={`Home (${homeShortcut})`}
              aria-pressed={isHomeActive}
              onClick={() => eventBus.emit('home.show', { source: 'dock' })}
              className={cn(
                'relative flex flex-col items-center justify-center w-11 h-11 rounded-[var(--radius-md)] cursor-pointer',
                'transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)]',
                animation !== 'off' && 'hover:-translate-y-1 hover:scale-105 active:scale-95',
                isHomeActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
              )}
            >
              <span
                className="w-5 h-5 inline-flex items-center justify-center"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: SOREN_MARK_SVG }}
              />
              {isHomeActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
                />
              )}
            </button>
          </Tooltip>

          <span className="w-px h-6 bg-[var(--border)] mx-0.5" aria-hidden="true" />

          {visible.map((item) => {
            const menuItems = buildDockItemMenuSpecs(item).map((spec) => ({
              id: spec.id,
              label: spec.label,
              onSelect: () => {
                if (spec.id === 'open') activateItem(item);
                else if (spec.id === 'unpin') unpinTool(item.id);
                else toggleHidden('app', item.id);
              },
            }));

            return (
              <Menu
                key={item.key}
                open={openMenuKey === item.key}
                onOpenChange={(next) => {
                  if (!next) setOpenMenuKey(null);
                }}
                align="center"
                side="top"
                items={menuItems}
                trigger={
                  <Tooltip content={item.label} side="top">
                    <button
                      type="button"
                      data-dock-btn="true"
                      data-dock-key={item.key}
                      data-dock-app={item.kind === 'app' ? item.id : undefined}
                      data-dock-tool={item.kind === 'tool' ? item.id : undefined}
                      aria-label={`${item.label}${item.isOpen ? (item.isMinimized ? ' (minimized)' : ' (open)') : ''}`}
                      aria-pressed={item.isFocused}
                      onClick={(e) => {
                        e.stopPropagation();
                        activateItem(item);
                      }}
                      onKeyDown={(e) => {
                        if (isDockContextMenuShortcut(e)) {
                          e.preventDefault();
                          e.stopPropagation();
                          setOpenMenuKey(item.key);
                          return;
                        }
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          activateItem(item);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenMenuKey(item.key);
                      }}
                      className={cn(
                        'relative flex flex-col items-center justify-center w-11 h-11 rounded-[var(--radius-md)] cursor-pointer',
                        'transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)]',
                        animation !== 'off' &&
                          'hover:-translate-y-1 hover:scale-105 active:scale-95',
                        item.isFocused
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
                      )}
                    >
                      <AppIcon id={item.icon} className="w-5 h-5" />
                      {item.isOpen && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'absolute bottom-1 w-1.5 h-1.5 rounded-full',
                            item.isFocused ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]',
                          )}
                        />
                      )}
                    </button>
                  </Tooltip>
                }
              />
            );
          })}

          {overflow.length > 0 && (
            <div className="relative">
              <Tooltip content={`More apps (${overflow.length})`} side="top">
                <button
                  type="button"
                  data-dock-btn="true"
                  data-testid="dock-overflow-btn"
                  aria-label={`More dock items (${overflow.length})`}
                  aria-expanded={overflowOpen}
                  onClick={() => setOverflowOpen((o) => !o)}
                  className="flex items-center justify-center w-11 h-11 rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </Tooltip>

              {overflowOpen && (
                <div
                  data-testid="dock-overflow-popover"
                  role="menu"
                  aria-label="More dock applications"
                  className="absolute bottom-14 right-0 w-48 rounded-[var(--radius-lg)] soren-glass p-1.5 shadow-[var(--shadow-lg)] space-y-0.5"
                >
                  {overflow.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        activateItem(item);
                        setOverflowOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--radius-sm)] text-xs text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <AppIcon id={item.icon} className="w-4 h-4 shrink-0" />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.isOpen && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </nav>
    </>
  );
}
