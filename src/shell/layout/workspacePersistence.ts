import {
  LayoutConfigSchema,
  WorkspacesStateSchema,
  type LayoutConfig,
  type WindowState,
  type WorkspaceSnapshot,
} from '@/contract';
import { getApp, getTool } from '@/core/registry';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { pushToast } from '@/ui/primitives';
import {
  clampWindowToCanvas,
  computeSnapRect,
  createDefaultLayout,
  isSnappedMode,
  normalizeZOrder,
  type CanvasMetrics,
} from './layoutMath';

import { createSeedWorkspaces } from './workspaceSeeds';
export { createSeedWorkspaces };

export function sanitizeWorkspaceWindows(
  windows: WindowState[],
  workspaceId: string,
  canvas: CanvasMetrics,
  focusedWindowId: string | null,
  notifyMissing = false,
): WindowState[] {
  const missingApps = Array.from(
    new Set(windows.filter((w) => !getApp(w.appId)).map((w) => w.appId)),
  );
  if (notifyMissing && missingApps.length > 0) {
    pushToast({
      title: 'Workspace warning',
      description: `Skipped unregistered app(s): ${missingApps.join(', ')}.`,
      tone: 'warn',
    });
  }
  const clamped = windows
    .filter((w) => Boolean(getApp(w.appId)))
    .map((w) => {
      // Snapped/fullscreen windows store their last pixel rect; recompute it for
      // the current canvas so a restored maximized window still fills the desk.
      if (isSnappedMode(w.mode)) {
        return { ...w, ...computeSnapRect(w.mode, canvas), workspaceId };
      }
      const appMin = getMinSizeForApp(w.appId, w.toolId);
      const minSize = w.mode === 'compact' ? { w: 260, h: 160 } : appMin;
      return clampWindowToCanvas({ ...w, workspaceId }, canvas, minSize);
    });
  return normalizeZOrder(clamped, focusedWindowId);
}

export function resolveSafeFocusedWindowId(
  windows: WindowState[],
  preferredId: string | null | undefined,
): string | null {
  if (preferredId && windows.some((w) => w.id === preferredId && !w.minimized)) {
    return preferredId;
  }
  return getTopFocusedWindowId(windows);
}

export async function loadWorkspacesFromStorage(
  canvas: CanvasMetrics,
): Promise<{ workspaces: WorkspaceSnapshot[]; fellBack: boolean }> {
  const seed = createSeedWorkspaces(canvas);
  const res = await getServices().storage.get<unknown>(STORAGE_KEYS.WORKSPACES);
  if (!res.ok || res.value === null) {
    return { workspaces: seed, fellBack: false };
  }

  const parsed = WorkspacesStateSchema.safeParse(res.value);
  if (!parsed.success) {
    pushToast({
      title: 'Corrupt workspace snapshot detected',
      description: 'Restored default Main, Study, and Dev workspaces safely.',
      tone: 'warn',
    });
    return { workspaces: seed, fellBack: true };
  }

  return { workspaces: parsed.data.workspaces, fellBack: false };
}

export async function saveLayoutAndWorkspaces(
  layout: LayoutConfig,
  workspaces: WorkspaceSnapshot[],
): Promise<void> {
  const layoutRes = await getServices().storage.set(STORAGE_KEYS.LAYOUT, layout);
  if (!layoutRes.ok) {
    pushToast({
      title: 'Layout save failed',
      description: layoutRes.error.message,
      tone: 'danger',
    });
  }
  await getServices().storage.set(STORAGE_KEYS.WORKSPACES, {
    version: 1,
    workspaces,
  });
}

export function syncWorkspaceSnapshot(
  workspaces: WorkspaceSnapshot[],
  activeWorkspaceId: string,
  windows: WindowState[],
  focusedWindowId: string | null,
): WorkspaceSnapshot[] {
  const exists = workspaces.some((ws) => ws.id === activeWorkspaceId);
  if (!exists) {
    return [
      ...workspaces,
      { id: activeWorkspaceId, name: activeWorkspaceId, windows, focusedWindowId },
    ];
  }
  return workspaces.map((ws) =>
    ws.id === activeWorkspaceId ? { ...ws, windows, focusedWindowId } : ws,
  );
}

export function getTopFocusedWindowId(windows: WindowState[]): string | null {
  return windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null;
}

export function getMinSizeForApp(appId: string, toolId?: string) {
  if (toolId) {
    const tool = getTool(toolId);
    if (tool?.manifest.minSize) return tool.manifest.minSize;
  }
  return getApp(appId)?.manifest.minSize ?? { w: 280, h: 200 };
}

export function suspendWindowsList(windows: WindowState[]): void {
  for (const win of windows) {
    if (!win.minimized) {
      getApp(win.appId)?.lifecycle.onSuspend();
    }
  }
}

export function resumeWindowsList(windows: WindowState[]): void {
  for (const win of windows) {
    if (!win.minimized) {
      getApp(win.appId)?.lifecycle.onResume();
    }
  }
}

export function computeSnappedWindows(
  windows: WindowState[],
  windowId: string,
  rect: { x: number; y: number; w: number; h: number },
  target: WindowState['mode'],
  restoreOverride?: { x: number; y: number; w: number; h: number },
): WindowState[] {
  const updated = windows.map((w) =>
    w.id === windowId
      ? {
          ...w,
          ...rect,
          mode: target,
          minimized: false,
          restoreRect:
            restoreOverride ??
            (w.mode === 'normal' ? { x: w.x, y: w.y, w: w.w, h: w.h } : w.restoreRect),
        }
      : w,
  );
  return normalizeZOrder(updated, windowId);
}

export function computeRestoredFullscreenWindows(
  windows: WindowState[],
  target: WindowState,
  canvas: CanvasMetrics,
): WindowState[] {
  const restore = target.restoreRect ?? {
    x: 120,
    y: canvas.topInset + 32,
    w: getApp(target.appId)?.manifest.defaultSize.w ?? 640,
    h: getApp(target.appId)?.manifest.defaultSize.h ?? 440,
  };
  return windows.map((w) =>
    w.id === target.id
      ? clampWindowToCanvas(
          { ...w, ...restore, mode: 'normal', restoreRect: undefined },
          canvas,
          getMinSizeForApp(w.appId),
        )
      : w,
  );
}

export function computeToggledCompactWindows(
  windows: WindowState[],
  target: WindowState,
  canvas: CanvasMetrics,
): WindowState[] {
  if (target.mode === 'compact') {
    const restore = target.restoreRect ?? {
      x: target.x,
      y: target.y,
      w: getApp(target.appId)?.manifest.defaultSize.w ?? 600,
      h: getApp(target.appId)?.manifest.defaultSize.h ?? 420,
    };
    return windows.map((w) =>
      w.id === target.id
        ? clampWindowToCanvas(
            { ...w, ...restore, mode: 'normal', restoreRect: undefined },
            canvas,
            getMinSizeForApp(w.appId),
          )
        : w,
    );
  }
  return windows.map((w) =>
    w.id === target.id
      ? clampWindowToCanvas(
          {
            ...w,
            x: target.x,
            y: target.y,
            w: 320,
            h: 220,
            mode: 'compact',
            restoreRect: { x: w.x, y: w.y, w: w.w, h: w.h },
          },
          canvas,
          { w: 260, h: 160 },
        )
      : w,
  );
}

export function buildAppWindowState(opts: {
  id: string;
  appId: string;
  toolId?: string;
  origin: { x: number; y: number };
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  z: number;
  workspaceId: string;
  canvas: CanvasMetrics;
}): WindowState {
  const { id, appId, toolId, origin, defaultSize, minSize, z, workspaceId, canvas } = opts;
  return clampWindowToCanvas(
    {
      id,
      appId,
      ...(toolId ? { toolId } : {}),
      x: origin.x,
      y: origin.y,
      w: defaultSize.w,
      h: defaultSize.h,
      z,
      mode: 'normal',
      minimized: false,
      workspaceId,
    },
    canvas,
    minSize,
  );
}

export function upsertWorkspaceSnapshot(
  workspaces: WorkspaceSnapshot[],
  snapshot: WorkspaceSnapshot,
  restoredWindows: WindowState[],
): WorkspaceSnapshot[] {
  return workspaces.some((ws) => ws.id === snapshot.id)
    ? workspaces.map((ws) =>
        ws.id === snapshot.id ? { ...snapshot, windows: restoredWindows } : ws,
      )
    : [...workspaces, { ...snapshot, windows: restoredWindows }];
}

export function resizeWindowsForCanvas(
  windows: WindowState[],
  canvas: CanvasMetrics,
): WindowState[] {
  return windows.map((w) => {
    if (isSnappedMode(w.mode)) {
      return { ...w, ...computeSnapRect(w.mode, canvas) };
    }
    const clamped = clampWindowToCanvas(w, canvas, getMinSizeForApp(w.appId, w.toolId));
    const maxRightX = Math.max(8, canvas.width - clamped.w - 8);
    return clamped.x > maxRightX ? { ...clamped, x: maxRightX } : clamped;
  });
}

export async function loadHydratedDesktopState(canvas: CanvasMetrics): Promise<{
  workspaces: WorkspaceSnapshot[];
  windows: WindowState[];
  activeWorkspaceId: string;
  focusedWindowId: string | null;
  needsResave: boolean;
}> {
  const { workspaces } = await loadWorkspacesFromStorage(canvas);
  const res = await getServices().storage.get<unknown>(STORAGE_KEYS.LAYOUT);
  const fb = createDefaultLayout(canvas);

  if (!res.ok) {
    pushToast({
      title: 'Failed to load saved layout',
      description: `${res.error.message} Restored default desktop.`,
      tone: 'warn',
    });
    return { workspaces, ...fb, needsResave: false };
  }
  if (res.value === null) {
    return { workspaces, ...fb, needsResave: false };
  }

  const parsed = LayoutConfigSchema.safeParse(res.value);
  if (!parsed.success) {
    pushToast({
      title: 'Corrupt layout detected',
      description: 'Saved window layout was invalid and has been safely reset.',
      tone: 'warn',
    });
    return { workspaces, ...fb, needsResave: true };
  }

  const normalized = sanitizeWorkspaceWindows(
    parsed.data.windows,
    parsed.data.activeWorkspaceId,
    canvas,
    parsed.data.focusedWindowId,
  );
  return {
    workspaces: syncWorkspaceSnapshot(
      workspaces,
      parsed.data.activeWorkspaceId,
      normalized,
      parsed.data.focusedWindowId,
    ),
    windows: normalized,
    activeWorkspaceId: parsed.data.activeWorkspaceId,
    focusedWindowId: parsed.data.focusedWindowId,
    needsResave: false,
  };
}
