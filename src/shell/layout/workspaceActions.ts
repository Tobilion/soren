import type { WindowState, WorkspaceSnapshot } from '@/contract';
import {
  clampWindowToCanvas,
  computeSnapRect,
  isSnappedMode,
  type CanvasMetrics,
  type SnapTarget,
} from './layoutMath';
import {
  computeSnappedWindows,
  getMinSizeForApp,
  resolveSafeFocusedWindowId,
  resumeWindowsList,
  sanitizeWorkspaceWindows,
  saveLayoutAndWorkspaces,
  suspendWindowsList,
  syncWorkspaceSnapshot,
} from './workspacePersistence';

export function createLayoutPersister(
  getState: () => {
    workspaces: WorkspaceSnapshot[];
    activeWorkspaceId: string;
    windows: WindowState[];
    focusedWindowId: string | null;
  },
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const state = getState();
      const updatedWorkspaces = syncWorkspaceSnapshot(
        state.workspaces,
        state.activeWorkspaceId,
        state.windows,
        state.focusedWindowId,
      );
      void saveLayoutAndWorkspaces(
        {
          version: 1,
          activeWorkspaceId: state.activeWorkspaceId,
          windows: state.windows,
          focusedWindowId: state.focusedWindowId,
        },
        updatedWorkspaces,
      );
    }, 300);
  };
}

export function computeSwitchWorkspaceState(opts: {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windows: WindowState[];
  focusedWindowId: string | null;
  targetWorkspaceId: string;
  canvas: CanvasMetrics;
}): {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windows: WindowState[];
  focusedWindowId: string | null;
} | null {
  const { workspaces, activeWorkspaceId, windows, focusedWindowId, targetWorkspaceId, canvas } =
    opts;
  if (targetWorkspaceId === activeWorkspaceId) return null;
  const savedWorkspaces = syncWorkspaceSnapshot(
    workspaces,
    activeWorkspaceId,
    windows,
    focusedWindowId,
  );
  const target = savedWorkspaces.find((ws) => ws.id === targetWorkspaceId);
  if (!target) return null;
  suspendWindowsList(windows);
  const restored = sanitizeWorkspaceWindows(
    target.windows,
    target.id,
    canvas,
    target.focusedWindowId ?? null,
    true,
  );
  const safeFocusedId = resolveSafeFocusedWindowId(restored, target.focusedWindowId);
  resumeWindowsList(restored);
  return {
    workspaces: savedWorkspaces,
    activeWorkspaceId: target.id,
    windows: restored,
    focusedWindowId: safeFocusedId,
  };
}

export function computeCreateWorkspaceState(opts: {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windows: WindowState[];
  focusedWindowId: string | null;
  name: string;
}): {
  snapshot: WorkspaceSnapshot;
  workspaces: WorkspaceSnapshot[];
  windows: WindowState[];
  focusedWindowId: string | null;
} {
  const { workspaces, activeWorkspaceId, windows, focusedWindowId, name } = opts;
  const syncedWorkspaces = syncWorkspaceSnapshot(
    workspaces,
    activeWorkspaceId,
    windows,
    focusedWindowId,
  );
  const id = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const idMap = new Map<string, string>();
  const clonedWindows = windows.map((w, idx) => {
    const nextId = `win-${w.appId}-${id}-${idx}`;
    idMap.set(w.id, nextId);
    return { ...w, id: nextId, workspaceId: id };
  });
  const nextFocusedId = focusedWindowId ? (idMap.get(focusedWindowId) ?? null) : null;
  const snapshot: WorkspaceSnapshot = {
    id,
    name: name.trim() || `Workspace ${workspaces.length + 1}`,
    windows: clonedWindows,
    focusedWindowId: nextFocusedId,
  };
  return {
    snapshot,
    workspaces: [...syncedWorkspaces, snapshot],
    windows: snapshot.windows,
    focusedWindowId: nextFocusedId,
  };
}

export function computeDeleteWorkspaceState(opts: {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  targetId: string;
  canvas: CanvasMetrics;
}): {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId?: string;
  windows?: WindowState[];
  focusedWindowId?: string | null;
} | null {
  const { workspaces, activeWorkspaceId, targetId, canvas } = opts;
  if (workspaces.length <= 1) return null;
  const remaining = workspaces.filter((ws) => ws.id !== targetId);
  if (activeWorkspaceId !== targetId) {
    return { workspaces: remaining };
  }
  const next = remaining[0]!;
  const restored = sanitizeWorkspaceWindows(
    next.windows,
    next.id,
    canvas,
    next.focusedWindowId ?? null,
  );
  return {
    workspaces: remaining,
    activeWorkspaceId: next.id,
    windows: restored,
    focusedWindowId: next.focusedWindowId ?? null,
  };
}

export function computeMovedWindows(
  windows: WindowState[],
  windowId: string,
  x: number,
  y: number,
  canvas: CanvasMetrics,
): WindowState[] {
  return windows.map((w) =>
    w.id === windowId
      ? clampWindowToCanvas(
          { ...w, x, y, mode: isSnappedMode(w.mode) ? 'normal' : w.mode },
          canvas,
          getMinSizeForApp(w.appId, w.toolId),
        )
      : w,
  );
}

export function computeResizedWindows(
  windows: WindowState[],
  windowId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  canvas: CanvasMetrics,
): WindowState[] {
  return windows.map((win) =>
    win.id === windowId
      ? clampWindowToCanvas(
          { ...win, x, y, w, h, mode: 'normal', restoreRect: undefined },
          canvas,
          getMinSizeForApp(win.appId, win.toolId),
        )
      : win,
  );
}

export function computeMinimizeAllState(opts: {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
}): {
  windows?: WindowState[];
  workspaces?: WorkspaceSnapshot[];
  focusedWindowId: null;
  changed: boolean;
} {
  const { windows, workspaces, activeWorkspaceId } = opts;
  const visible = windows.filter((w) => w.workspaceId === activeWorkspaceId && !w.minimized);
  if (visible.length === 0) {
    return { focusedWindowId: null, changed: false };
  }
  suspendWindowsList(visible);
  const updated = windows.map((w) =>
    w.workspaceId === activeWorkspaceId ? { ...w, minimized: true } : w,
  );
  return {
    windows: updated,
    workspaces: syncWorkspaceSnapshot(workspaces, activeWorkspaceId, updated, null),
    focusedWindowId: null,
    changed: true,
  };
}

export function computeSnapActionState(opts: {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windowId: string;
  target: SnapTarget;
  canvas: CanvasMetrics;
  restoreOverride?: { x: number; y: number; w: number; h: number };
}): {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  focusedWindowId: string;
} {
  const { windows, workspaces, activeWorkspaceId, windowId, target, canvas, restoreOverride } =
    opts;
  const rect = computeSnapRect(target, canvas);
  const normalized = computeSnappedWindows(windows, windowId, rect, target, restoreOverride);
  return {
    windows: normalized,
    workspaces: syncWorkspaceSnapshot(workspaces, activeWorkspaceId, normalized, windowId),
    focusedWindowId: windowId,
  };
}
