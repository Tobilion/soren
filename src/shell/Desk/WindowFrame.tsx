import React from 'react';
import { motion } from 'motion/react';
import type { AppDefinition, WindowState } from '@/contract';
import { getTool } from '@/core/registry';
import { cn } from '@/lib/utils';
import { WindowChrome } from '@/shell/chrome/WindowChrome';
import { CHROME_STYLES } from '@/shell/chrome/chromeStyles';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { detectSnapZone, type CanvasMetrics, type SnapTarget } from '@/shell/layout/layoutMath';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { effectiveAnimationLevel, getMotionTransition } from '@/ui/motion';

type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface WindowFrameProps {
  win: WindowState;
  app: AppDefinition;
  isFocused: boolean;
  canvas: CanvasMetrics;
  onSnapPreviewChange: (snap: SnapTarget | null) => void;
}

export function WindowFrame({
  win,
  app,
  isFocused,
  canvas,
  onSnapPreviewChange,
}: WindowFrameProps): React.ReactElement {
  const focusWindow = useLayoutStore((s) => s.focusWindow);
  const closeWindow = useLayoutStore((s) => s.closeWindow);
  const minimizeWindow = useLayoutStore((s) => s.minimizeWindow);
  const moveWindow = useLayoutStore((s) => s.moveWindow);
  const resizeWindow = useLayoutStore((s) => s.resizeWindow);
  const snapWindow = useLayoutStore((s) => s.snapWindow);
  const toggleFullscreen = useLayoutStore((s) => s.toggleFullscreen);
  const toggleCompact = useLayoutStore((s) => s.toggleCompact);

  const fullscreenShortcut = useShortcutStore((s) => s.getCombo('window.fullscreen'));
  const resolvedChromeStyle = useWindowSettingsStore((s) => s.resolvedStyle);
  const snapEnabled = useWindowSettingsStore((s) => s.settings.snapEnabled);
  const snapTolerancePx = useWindowSettingsStore((s) => s.settings.snapTolerancePx);

  const animationSetting = useThemeStore((s) => s.settings.animation);
  const animation = effectiveAnimationLevel(animationSetting);
  const glass = useThemeStore((s) => s.settings.glass);
  const reduceTransparency = useThemeStore((s) => s.settings.reduceTransparency);
  const dimInactiveDuringFocus = useFocusRuntime((s) =>
    Boolean(s.active && s.settings.dimOtherWindows),
  );

  const poppedTool = win.toolId ? getTool(win.toolId) : undefined;
  const windowTitle = poppedTool ? poppedTool.manifest.name : app.manifest.name;
  const windowIcon = poppedTool ? poppedTool.manifest.icon : app.manifest.icon;
  const chromeHeight = CHROME_STYLES[resolvedChromeStyle].titleBarHeightPx;
  const isFocusWindow = app.id === 'focus' || win.toolId === 'pomodoro' || win.toolId === 'timer';

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focusWindow(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;
    const origRect =
      win.mode === 'normal' ? { x: win.x, y: win.y, w: win.w, h: win.h } : win.restoreRect;
    let currentSnap: SnapTarget | null = null;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      moveWindow(win.id, origX + dx, origY + dy);
      currentSnap = snapEnabled
        ? detectSnapZone(ev.clientX, ev.clientY, canvas, snapTolerancePx)
        : null;
      onSnapPreviewChange(currentSnap);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      if (currentSnap) {
        snapWindow(win.id, currentSnap, origRect);
      }
      onSnapPreviewChange(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizeStart = (dir: ResizeDirection) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: win.x, y: win.y, w: win.w, h: win.h };
    const baseMin = poppedTool?.manifest.minSize ?? app.manifest.minSize;
    const minW = win.mode === 'compact' ? 260 : Math.max(240, baseMin.w);
    const minH =
      win.mode === 'compact' ? 160 : Math.max(baseMin.h, chromeHeight + 120);

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let nextX = orig.x;
      let nextY = orig.y;
      let nextW = orig.w;
      let nextH = orig.h;

      const freeBottom = canvas.height - canvas.bottomInset;
      if (dir.includes('e')) nextW = Math.max(minW, orig.w + dx);
      if (dir.includes('s')) {
        nextH = Math.min(Math.max(minH, orig.h + dy), Math.max(minH, freeBottom - orig.y));
      }
      if (dir.includes('w')) {
        const candidateW = Math.max(minW, orig.w - dx);
        nextX = orig.x + (orig.w - candidateW);
        nextW = candidateW;
      }
      if (dir.includes('n')) {
        const maxBottom = orig.y + orig.h;
        const candidateY = Math.max(canvas.topInset, Math.min(maxBottom - minH, orig.y + dy));
        nextY = candidateY;
        nextH = maxBottom - candidateY;
      }

      resizeWindow(win.id, nextX, nextY, nextW, nextH);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const isTerminal = app.manifest.identity.surface === 'terminal';
  const isPaper = app.manifest.identity.surface === 'paper';
  const useGlass = !isTerminal && !isPaper && glass !== 'off' && !reduceTransparency;

  const surfaceClass = isTerminal
    ? 'bg-[var(--surface-terminal)] text-[var(--terminal-text)] border border-[var(--terminal-border)] shadow-[var(--shadow-lg)]'
    : isPaper
      ? 'bg-[var(--surface-paper)] text-[var(--text)] border border-[var(--border)] shadow-[var(--shadow-lg)]'
      : useGlass
        ? 'soren-glass text-[var(--text)]'
        : 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-[var(--shadow-lg)]';

  const AppWindow = app.Window;
  const AppWidget = poppedTool ? undefined : app.Widget;
  const PoppedToolComp = poppedTool?.Tool;

  return (
    <section
      role="dialog"
      tabIndex={-1}
      aria-label={windowTitle}
      data-window-id={win.id}
      data-app-id={app.id}
      data-tool-id={win.toolId ?? undefined}
      data-chrome-style={resolvedChromeStyle}
      data-focused={isFocused ? 'true' : 'false'}
      onPointerDown={(e) => {
        if (!isFocused) focusWindow(win.id);
        const target = e.target as HTMLElement | null;
        if (target && !target.closest('button, input, textarea, select, a, [tabindex]')) {
          e.currentTarget.focus({ preventScroll: true });
        }
      }}
      style={{
        transform: `translate3d(${win.x}px, ${win.y}px, 0)`,
        width: `${win.w}px`,
        height: `${win.h}px`,
        zIndex: 10 + win.z,
      }}
      className="fixed top-0 left-0 outline-none"
    >
      <motion.div
        initial={animation === 'off' ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={
          animation === 'off'
            ? undefined
            : { opacity: 0, scale: 0.94, transition: getMotionTransition(animation, 'fast') }
        }
        transition={getMotionTransition(animation, 'spring')}
        className={cn(
          'soren-chrome-window relative flex flex-col w-full h-full overflow-hidden rounded-[var(--win-radius)] transition-opacity',
          surfaceClass,
          isFocused
            ? 'ring-1 ring-[var(--border-strong)]'
            : dimInactiveDuringFocus && !isFocusWindow
              ? 'opacity-60'
              : 'opacity-95',
        )}
      >
        <div className="flex flex-col w-full h-full">
          <WindowChrome
            styleId={resolvedChromeStyle}
            title={windowTitle}
            icon={windowIcon}
            isFocused={isFocused}
            isFullscreen={win.mode === 'fullscreen'}
            isTerminal={isTerminal}
            windowWidth={win.w}
            snapActions={{
              isFullscreen: win.mode === 'fullscreen',
              isCompact: win.mode === 'compact',
              hasWidget: Boolean(AppWidget),
              fullscreenShortcut,
              onToggleCompact: () => toggleCompact(win.id),
              onSnap: (target) => {
                if (target === 'fullscreen') toggleFullscreen(win.id);
                else snapWindow(win.id, target);
              },
            }}
            onDragStart={handleDragStart}
            onDoubleClickTitleBar={() => toggleFullscreen(win.id)}
            onClose={() => closeWindow(win.id)}
            onMinimize={() => minimizeWindow(win.id)}
            onToggleMaximize={() => toggleFullscreen(win.id)}
          />

          <div className="flex-1 min-h-0 overflow-auto">
            {PoppedToolComp && poppedTool ? (
              <div className="h-full p-4 overflow-y-auto">
                <PoppedToolComp toolId={poppedTool.id} isPoppedOut={true} />
              </div>
            ) : win.mode === 'compact' && AppWidget ? (
              <AppWidget
                windowId={win.id}
                appId={app.id}
                isFocused={isFocused}
                onExpand={() => toggleCompact(win.id)}
              />
            ) : (
              <AppWindow
                windowId={win.id}
                appId={app.id}
                isFocused={isFocused}
                mode={win.mode}
                onRequestClose={() => closeWindow(win.id, true)}
              />
            )}
          </div>
        </div>
      </motion.div>

      {(
        [
          ['n', 'top-0 left-3 right-3 h-1.5 cursor-ns-resize'],
          ['s', 'bottom-0 left-3 right-3 h-1.5 cursor-ns-resize'],
          ['e', 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize'],
          ['w', 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize'],
          ['nw', 'top-0 left-0 w-4 h-4 cursor-nwse-resize'],
          ['ne', 'top-0 right-0 w-4 h-4 cursor-nesw-resize'],
          ['sw', 'bottom-0 left-0 w-4 h-4 cursor-nesw-resize'],
          ['se', 'bottom-0 right-0 w-4 h-4 cursor-nwse-resize'],
        ] as const
      ).map(([dir, cls]) => (
        <div key={dir} onPointerDown={handleResizeStart(dir)} className={cn('absolute', cls)} />
      ))}
    </section>
  );
}
