import React from 'react';
import { AnimatePresence } from 'motion/react';
import { getApp } from '@/core/registry';
import { resolveCanvasInsets } from '@/shell/layout/canvasInsets';
import { computeSnapRect, type SnapTarget } from '@/shell/layout/layoutMath';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useDockStore } from './dockStore';
import { WindowFrame } from './WindowFrame';

export function WindowManager(): React.ReactElement {
  const windows = useLayoutStore((s) => s.windows);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);
  const focusedWindowId = useLayoutStore((s) => s.focusedWindowId);
  const canvas = useLayoutStore((s) => s.canvas);
  const setCanvas = useLayoutStore((s) => s.setCanvas);
  const dockVisibility = useDockStore((s) => s.visibility);

  const [snapPreview, setSnapPreview] = React.useState<SnapTarget | null>(null);

  React.useEffect(() => {
    const updateCanvas = () => {
      setCanvas({
        width: window.innerWidth,
        height: window.innerHeight,
        ...resolveCanvasInsets(dockVisibility),
      });
    };
    updateCanvas();
    window.addEventListener('resize', updateCanvas);
    return () => window.removeEventListener('resize', updateCanvas);
  }, [setCanvas, dockVisibility]);

  const visibleWindows = windows
    .filter((w) => w.workspaceId === activeWorkspaceId && !w.minimized)
    .sort((a, b) => a.z - b.z);

  const snapGhost = snapPreview ? computeSnapRect(snapPreview, canvas) : null;

  return (
    <main aria-label="Workspace canvas" className="relative w-full h-full overflow-hidden">
      {snapGhost && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${snapGhost.x}px, ${snapGhost.y}px, 0)`,
            width: `${snapGhost.w}px`,
            height: `${snapGhost.h}px`,
            zIndex: 'var(--z-window)',
          }}
          className="fixed top-0 left-0 rounded-[var(--win-radius)] border-2 border-[var(--accent)] bg-[var(--accent-soft)] pointer-events-none"
        />
      )}

      <AnimatePresence>
        {visibleWindows.map((win) => {
          const app = getApp(win.appId);
          if (!app) return null;
          return (
            <WindowFrame
              key={win.id}
              win={win}
              app={app}
              isFocused={win.id === focusedWindowId}
              canvas={canvas}
              onSnapPreviewChange={setSnapPreview}
            />
          );
        })}
      </AnimatePresence>
    </main>
  );
}
