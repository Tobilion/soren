// Soren — outer window chrome contract (Phase 8h).
//
// The native title bar is hidden and replaced by the Soren TopBar. Windows/Linux
// draw the native minimize/maximize/close controls over the TopBar via Electron's
// Window Controls Overlay; the renderer only needs to report the active theme colors
// and can toggle maximize for an explicit title-bar double-click fallback.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const WINDOW_TITLEBAR_OVERLAY = 'window:titlebarOverlay';
export const WINDOW_TOGGLE_MAXIMIZE = 'window:toggleMaximize';
export const WINDOW_STATE = 'window:state';

export const TitleBarOverlaySchema = z.object({
  color: z.string().min(1),
  symbolColor: z.string().min(1),
  height: z.number().int().min(24).max(64).optional(),
});
export type TitleBarOverlayInput = z.infer<typeof TitleBarOverlaySchema>;

export const WindowStateSchema = z.object({
  maximized: z.boolean(),
  fullscreen: z.boolean(),
});
export type OuterWindowState = z.infer<typeof WindowStateSchema>;

declareChannel(WINDOW_TITLEBAR_OVERLAY, TitleBarOverlaySchema, {
  response: z.object({ ok: z.literal(true) }),
  purpose: 'Match the native window-controls overlay to the active Soren theme.',
});

declareChannel(WINDOW_TOGGLE_MAXIMIZE, z.object({}), {
  response: WindowStateSchema,
  purpose: 'Toggle the outer window maximize state from the custom title bar.',
});

declareChannel(WINDOW_STATE, z.object({}), {
  response: WindowStateSchema,
  purpose: 'Read the outer window maximize/fullscreen state.',
});
