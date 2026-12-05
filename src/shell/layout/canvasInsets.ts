import type { DockVisibility } from '@/contract';

/**
 * Space reserved for the always-visible Dock at the bottom of the desk.
 * `topInset` is the Soren TopBar height (`--topbar-height` in tokens.css).
 */
export const CANVAS_INSETS = {
  topInset: 36,
  bottomInset: 88,
} as const;

/**
 * When the Dock auto-hides or is hidden, maximized windows may use the full
 * usable height. Keep a small edge gap so window shadows and resize handles
 * remain visible without reserving the Dock's full height.
 */
export const FLOATING_DOCK_BOTTOM_INSET = 12;

export function resolveCanvasInsets(visibility: DockVisibility): {
  topInset: number;
  bottomInset: number;
} {
  return {
    topInset: CANVAS_INSETS.topInset,
    bottomInset: visibility === 'always' ? CANVAS_INSETS.bottomInset : FLOATING_DOCK_BOTTOM_INSET,
  };
}
