import type { LaunchSizePreset, LayoutConfig, Size, WindowMode, WindowState } from '@/contract';
import { CANVAS_INSETS } from './canvasInsets';

export interface CanvasMetrics {
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
}

export type SnapTarget =
  | 'snapped-left'
  | 'snapped-right'
  | 'snapped-left-third'
  | 'snapped-center-third'
  | 'snapped-right-third'
  | 'fullscreen';

export const DEFAULT_CANVAS: CanvasMetrics = {
  width: 1440,
  height: 900,
  ...CANVAS_INSETS,
};

const MIN_VISIBLE_TITLE_WIDTH = 120;
const DEFAULT_SNAP_EDGE_TOLERANCE = 24;
const SNAP_GAP = 12;

export function scaleLaunchSize(defaultSize: Size, preset: LaunchSizePreset): Size {
  const factor = preset === 'compact' ? 0.85 : preset === 'large' ? 1.2 : 1;
  return {
    w: Math.round(defaultSize.w * factor),
    h: Math.round(defaultSize.h * factor),
  };
}

export function clampWindowToCanvas(
  win: WindowState,
  canvas: CanvasMetrics,
  minSize: Size = { w: 280, h: 200 },
): WindowState {
  const maxAvailW = Math.max(240, canvas.width - 16);
  const availHeight = Math.max(120, canvas.height - canvas.topInset - canvas.bottomInset);

  const effectiveMinW = Math.min(minSize.w, maxAvailW);
  const effectiveMinH = Math.min(minSize.h, availHeight);

  const clampedW = Math.min(Math.max(win.w, effectiveMinW), maxAvailW);
  const clampedH = Math.min(Math.max(win.h, effectiveMinH), availHeight);

  const minX = -clampedW + Math.min(MIN_VISIBLE_TITLE_WIDTH, clampedW);
  const maxX = canvas.width - Math.min(MIN_VISIBLE_TITLE_WIDTH, clampedW);
  const minY = canvas.topInset;
  // Keep both the full title bar (>= topInset) and the bottom edge (<= height - bottomInset) clear of the dock.
  const maxY = Math.max(minY, canvas.height - canvas.bottomInset - clampedH);

  return {
    ...win,
    w: Math.round(clampedW),
    h: Math.round(clampedH),
    x: Math.round(Math.min(maxX, Math.max(minX, win.x))),
    y: Math.round(Math.min(maxY, Math.max(minY, win.y))),
  };
}

export function computeSnapRect(
  snap: SnapTarget,
  canvas: CanvasMetrics,
): { x: number; y: number; w: number; h: number } {
  const top = canvas.topInset + SNAP_GAP;
  const availW = Math.max(320, canvas.width - SNAP_GAP * 2);
  const availH = Math.max(120, canvas.height - canvas.topInset - canvas.bottomInset - SNAP_GAP * 2);

  if (snap === 'fullscreen') {
    return {
      x: SNAP_GAP,
      y: top,
      w: Math.round(availW),
      h: Math.round(availH),
    };
  }

  if (snap === 'snapped-left') {
    return {
      x: SNAP_GAP,
      y: top,
      w: Math.round((availW - SNAP_GAP) / 2),
      h: Math.round(availH),
    };
  }

  if (snap === 'snapped-right') {
    const halfW = Math.round((availW - SNAP_GAP) / 2);
    return {
      x: SNAP_GAP + halfW + SNAP_GAP,
      y: top,
      w: halfW,
      h: Math.round(availH),
    };
  }

  const thirdW = Math.round((availW - SNAP_GAP * 2) / 3);
  if (snap === 'snapped-left-third') {
    return { x: SNAP_GAP, y: top, w: thirdW, h: Math.round(availH) };
  }
  if (snap === 'snapped-center-third') {
    return { x: SNAP_GAP + thirdW + SNAP_GAP, y: top, w: thirdW, h: Math.round(availH) };
  }
  return {
    x: SNAP_GAP + (thirdW + SNAP_GAP) * 2,
    y: top,
    w: thirdW,
    h: Math.round(availH),
  };
}

export function detectSnapZone(
  pointerX: number,
  pointerY: number,
  canvas: CanvasMetrics,
  tolerancePx: number = DEFAULT_SNAP_EDGE_TOLERANCE,
): SnapTarget | null {
  const tol = Math.min(64, Math.max(8, Math.round(tolerancePx)));
  if (pointerX <= tol) {
    return 'snapped-left';
  }
  if (pointerX >= canvas.width - tol) {
    return 'snapped-right';
  }
  if (pointerY <= canvas.topInset + Math.max(10, Math.round(tol * 0.6))) {
    const third = canvas.width / 3;
    if (pointerX < third) return 'snapped-left-third';
    if (pointerX > third * 2) return 'snapped-right-third';
    return 'fullscreen';
  }
  return null;
}

export function computeCascadeOrigin(
  existing: WindowState[],
  size: Size,
  canvas: CanvasMetrics,
): { x: number; y: number } {
  const freeHeight = Math.max(120, canvas.height - canvas.topInset - canvas.bottomInset);
  const effW = Math.min(size.w, Math.max(240, canvas.width - 16));
  const effH = Math.min(size.h, freeHeight);

  const centerX = Math.round((canvas.width - effW) / 2);
  const centerY = Math.round(canvas.topInset + (freeHeight - effH) / 2);

  const openCount = existing.filter((w) => !w.minimized).length;
  const step = 24;
  const ringOffsets = [0, 1, -1, 2, -2, 3];
  const offset = (ringOffsets[openCount % ringOffsets.length] ?? 0) * step;

  const clamped = clampWindowToCanvas(
    {
      id: 'temp',
      appId: 'temp',
      x: centerX + offset,
      y: centerY + offset,
      w: effW,
      h: effH,
      z: 1,
      mode: 'normal',
      minimized: false,
      workspaceId: 'main',
    },
    canvas,
  );
  return { x: clamped.x, y: clamped.y };
}

export function normalizeZOrder(windows: WindowState[], focusedId: string | null): WindowState[] {
  const sorted = [...windows].sort((a, b) => {
    if (a.id === focusedId) return 1;
    if (b.id === focusedId) return -1;
    return a.z - b.z;
  });

  const zMap = new Map<string, number>();
  sorted.forEach((win, idx) => {
    zMap.set(win.id, idx + 1);
  });

  return windows.map((win) => ({
    ...win,
    z: zMap.get(win.id) ?? win.z,
  }));
}

export function isSnappedMode(mode: WindowMode): mode is SnapTarget {
  return mode !== 'normal' && mode !== 'compact';
}

export function createDefaultLayout(_canvas: CanvasMetrics = DEFAULT_CANVAS): LayoutConfig {
  return {
    version: 1,
    activeWorkspaceId: 'main',
    windows: [],
    focusedWindowId: null,
  };
}
