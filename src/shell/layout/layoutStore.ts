import { create } from 'zustand';
import { type WindowState, type WorkspaceSnapshot } from '@/contract';
import { getApp, getTool } from '@/core/registry';
import { canCloseWindow, flushPendingAppSaves } from '@/core/windowCloseGuard';
import { getWindowSettingsSnapshot } from '@/shell/chrome/windowSettingsStore';
import {
  computeCascadeOrigin,
  DEFAULT_CANVAS,
  normalizeZOrder,
  scaleLaunchSize,
  type CanvasMetrics,
  type SnapTarget,
} from './layoutMath';
import {
  computeMinimizeAllState,
  computeMovedWindows,
  computeResizedWindows,
  computeSnapActionState,
  computeSwitchWorkspaceState,
  createLayoutPersister,
} from './workspaceActions';
import {
  performCreateWorkspace,
  performDeleteWorkspace,
  performResetLayout,
  performRestoreWorkspaceSnapshot,
} from './workspaceMutations';
import {
  buildAppWindowState,
  computeRestoredFullscreenWindows,
  computeToggledCompactWindows,
  createSeedWorkspaces,
  getTopFocusedWindowId,
  loadHydratedDesktopState,
  resizeWindowsForCanvas,
  syncWorkspaceSnapshot,
} from './workspacePersistence';

interface LayoutStore {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  focusedWindowId: string | null;
  canvas: CanvasMetrics;
  hydrated: boolean;
  hydrate: (canvas?: CanvasMetrics) => Promise<void>;
  setCanvas: (canvas: CanvasMetrics) => void;
  openApp: (appId: string, toolId?: string) => void;
  focusWindow: (windowId: string) => void;
  closeWindow: (windowId: string, force?: boolean) => void;
  minimizeWindow: (windowId: string) => void;
  minimizeAllActiveWorkspaceWindows: () => void;
  restoreWindow: (windowId: string) => void;
  moveWindow: (windowId: string, x: number, y: number) => void;
  resizeWindow: (windowId: string, x: number, y: number, w: number, h: number) => void;
  snapWindow: (
    windowId: string,
    target: SnapTarget,
    restoreOverride?: { x: number; y: number; w: number; h: number },
  ) => void;
  toggleFullscreen: (windowId: string) => void;
  toggleCompact: (windowId: string) => void;
  switchWorkspace: (workspaceId: string) => void;
  switchWorkspaceByIndex: (index1Based: number) => void;
  createWorkspace: (name: string) => WorkspaceSnapshot;
  renameWorkspace: (id: string, name: string) => void;
  deleteWorkspace: (id: string) => void;
  saveCurrentWorkspaceSnapshot: () => void;
  restoreWorkspaceSnapshot: (snapshot: unknown) => boolean;
  resetLayout: () => void;
}

const scheduleSave = createLayoutPersister(() => useLayoutStore.getState());
const syncActive = (
  state: { workspaces: WorkspaceSnapshot[]; activeWorkspaceId: string },
  windows: WindowState[],
  focusedWindowId: string | null,
) => syncWorkspaceSnapshot(state.workspaces, state.activeWorkspaceId, windows, focusedWindowId);

export const useLayoutStore = create<LayoutStore>((set, get) => ({
  windows: [],
  workspaces: createSeedWorkspaces(DEFAULT_CANVAS),
  activeWorkspaceId: 'main',
  focusedWindowId: null,
  canvas: DEFAULT_CANVAS,
  hydrated: false,

  hydrate: async (canvasInput) => {
    const canvas = canvasInput ?? get().canvas;
    const loaded = await loadHydratedDesktopState(canvas);
    set({ canvas, ...loaded, hydrated: true });
    if (loaded.needsResave) scheduleSave();
  },

  setCanvas: (canvas) => {
    set((state) => ({
      canvas,
      windows: resizeWindowsForCanvas(state.windows, canvas),
    }));
  },

  openApp: (appId, toolId) => {
    const app = getApp(appId);
    if (!app) return;
    const tool = toolId ? getTool(toolId) : undefined;
    if (toolId && !tool) return;
    const state = get();
    const existing = state.windows.find(
      (w) =>
        w.appId === appId &&
        (w.toolId ?? undefined) === (toolId ?? undefined) &&
        w.workspaceId === state.activeWorkspaceId,
    );
    if (existing) {
      if (existing.minimized) get().restoreWindow(existing.id);
      else get().focusWindow(existing.id);
      return;
    }
    const baseSize = tool?.manifest.defaultSize ?? (toolId ? { w: 460, h: 480 } : app.manifest.defaultSize);
    const minSize = tool?.manifest.minSize ?? app.manifest.minSize;
    const launchSize = scaleLaunchSize(baseSize, getWindowSettingsSnapshot().launchSize);
    const origin = computeCascadeOrigin(state.windows, launchSize, state.canvas);
    const id = toolId ? `win-tool-${toolId}-${Date.now()}` : `win-${appId}-${Date.now()}`;
    const newWin = buildAppWindowState({
      id,
      appId,
      toolId,
      origin,
      defaultSize: launchSize,
      minSize,
      z: state.windows.length + 1,
      workspaceId: state.activeWorkspaceId,
      canvas: state.canvas,
    });
    const updated = normalizeZOrder([...state.windows, newWin], id);
    set({
      windows: updated,
      workspaces: syncWorkspaceSnapshot(state.workspaces, state.activeWorkspaceId, updated, id),
      focusedWindowId: id,
    });
    app.lifecycle.onActivate({ appId, windowId: id });
    scheduleSave();
  },

  focusWindow: (windowId) => {
    set((state) => {
      if (!state.windows.some((w) => w.id === windowId)) return state;
      const updated = normalizeZOrder(
        state.windows.map((w) => (w.id === windowId ? { ...w, minimized: false } : w)),
        windowId,
      );
      return {
        windows: updated,
        workspaces: syncActive(state, updated, windowId),
        focusedWindowId: windowId,
      };
    });
    scheduleSave();
  },

  closeWindow: (windowId, force = false) => {
    const state = get();
    const target = state.windows.find((w) => w.id === windowId);
    if (!target) return;
    if (!force && !canCloseWindow(windowId)) return;
    getApp(target.appId)?.lifecycle.onDispose();
    const remaining = state.windows.filter((w) => w.id !== windowId);
    const nextFocused = getTopFocusedWindowId(remaining);
    const normalized = normalizeZOrder(remaining, nextFocused);
    set({
      windows: normalized,
      workspaces: syncActive(state, normalized, nextFocused),
      focusedWindowId: nextFocused,
    });
    scheduleSave();
  },

  minimizeWindow: (windowId) => {
    const state = get();
    const target = state.windows.find((w) => w.id === windowId);
    if (!target) return;
    getApp(target.appId)?.lifecycle.onSuspend();
    const updated = state.windows.map((w) => (w.id === windowId ? { ...w, minimized: true } : w));
    const nextFocused = getTopFocusedWindowId(updated);
    set({
      windows: updated,
      workspaces: syncActive(state, updated, nextFocused),
      focusedWindowId: nextFocused,
    });
    scheduleSave();
  },

  minimizeAllActiveWorkspaceWindows: () => {
    const state = get();
    const res = computeMinimizeAllState({
      windows: state.windows,
      workspaces: state.workspaces,
      activeWorkspaceId: state.activeWorkspaceId,
    });
    if (!res.changed) {
      set({ focusedWindowId: null });
      return;
    }
    set({
      windows: res.windows!,
      workspaces: res.workspaces!,
      focusedWindowId: null,
    });
    scheduleSave();
  },

  restoreWindow: (windowId) => {
    const state = get();
    const target = state.windows.find((w) => w.id === windowId);
    if (!target) return;
    getApp(target.appId)?.lifecycle.onResume();
    const updated = normalizeZOrder(
      state.windows.map((w) => (w.id === windowId ? { ...w, minimized: false } : w)),
      windowId,
    );
    set({
      windows: updated,
      workspaces: syncActive(state, updated, windowId),
      focusedWindowId: windowId,
    });
    scheduleSave();
  },

  moveWindow: (windowId, x, y) => {
    const state = get();
    set({ windows: computeMovedWindows(state.windows, windowId, x, y, state.canvas) });
    scheduleSave();
  },

  resizeWindow: (windowId, x, y, w, h) => {
    const state = get();
    set({ windows: computeResizedWindows(state.windows, windowId, x, y, w, h, state.canvas) });
    scheduleSave();
  },

  snapWindow: (windowId, target, restoreOverride) => {
    const state = get();
    set(
      computeSnapActionState({
        windows: state.windows,
        workspaces: state.workspaces,
        activeWorkspaceId: state.activeWorkspaceId,
        windowId,
        target,
        canvas: state.canvas,
        restoreOverride,
      }),
    );
    scheduleSave();
  },

  toggleFullscreen: (windowId) => {
    const state = get();
    const target = state.windows.find((w) => w.id === windowId);
    if (!target) return;
    if (target.mode === 'fullscreen') {
      const updated = computeRestoredFullscreenWindows(state.windows, target, state.canvas);
      set({ windows: updated, focusedWindowId: windowId });
      scheduleSave();
      return;
    }
    get().snapWindow(windowId, 'fullscreen');
  },

  toggleCompact: (windowId) => {
    const state = get();
    const target = state.windows.find((w) => w.id === windowId);
    if (!target) return;
    const updated = computeToggledCompactWindows(state.windows, target, state.canvas);
    set({ windows: updated, focusedWindowId: windowId });
    scheduleSave();
  },

  switchWorkspace: (workspaceId) => {
    void flushPendingAppSaves();
    const state = get();
    const next = computeSwitchWorkspaceState({
      workspaces: state.workspaces,
      activeWorkspaceId: state.activeWorkspaceId,
      windows: state.windows,
      focusedWindowId: state.focusedWindowId,
      targetWorkspaceId: workspaceId,
      canvas: state.canvas,
    });
    if (!next) return;
    set(next);
    scheduleSave();
  },

  switchWorkspaceByIndex: (index1Based) => {
    const target = get().workspaces[index1Based - 1];
    if (target) get().switchWorkspace(target.id);
  },

  createWorkspace: (name) => {
    const next = performCreateWorkspace(get(), name);
    set({
      workspaces: next.workspaces,
      activeWorkspaceId: next.activeWorkspaceId,
      windows: next.windows,
      focusedWindowId: next.focusedWindowId,
    });
    scheduleSave();
    return next.snapshot;
  },

  renameWorkspace: (id, name) => {
    const clean = name.trim();
    if (!clean) return;
    set({ workspaces: get().workspaces.map((ws) => (ws.id === id ? { ...ws, name: clean } : ws)) });
    scheduleSave();
  },

  deleteWorkspace: (id) => {
    const next = performDeleteWorkspace(get(), id);
    if (!next) return;
    set(next);
    scheduleSave();
  },

  saveCurrentWorkspaceSnapshot: () => {
    const state = get();
    set({
      workspaces: syncWorkspaceSnapshot(
        state.workspaces,
        state.activeWorkspaceId,
        state.windows,
        state.focusedWindowId,
      ),
    });
    scheduleSave();
  },

  restoreWorkspaceSnapshot: (rawSnapshot) => {
    const next = performRestoreWorkspaceSnapshot(get(), rawSnapshot);
    if (!next) return false;
    set(next);
    scheduleSave();
    return true;
  },

  resetLayout: () => {
    const next = performResetLayout(get());
    set(next);
    scheduleSave();
  },
}));
