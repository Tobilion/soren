// Keeps the native Window Controls Overlay in step with the active theme.
// Runs only in the Electron renderer; browser previews silently skip the IPC.

import React from 'react';
import { WINDOW_TITLEBAR_OVERLAY } from '@/contract/windowChrome';
import { useThemeStore } from '@/shell/theme/themeStore';
import { resolveTitleBarOverlayColors } from './titleBarOverlay';

const TITLEBAR_OVERLAY_HEIGHT = 36;

export function useTitleBarOverlay(): void {
  const settings = useThemeStore((s) => s.settings);

  React.useEffect(() => {
    const api = window.soren;
    if (!api || typeof api.invoke !== 'function') return;

    // The DOM theme attributes are applied before React state updates; wait one
    // frame so the computed colors belong to the theme that just became active.
    const frame = window.requestAnimationFrame(() => {
      const bar = document.querySelector<HTMLElement>('[data-testid="soren-topbar"]');
      const bodyStyle = window.getComputedStyle(document.body);
      const barStyle = bar ? window.getComputedStyle(bar) : null;
      const colors = resolveTitleBarOverlayColors({
        topbarBg: barStyle?.backgroundColor || bodyStyle.backgroundColor,
        pageBg: bodyStyle.backgroundColor,
        text: bodyStyle.color,
      });
      void api
        .invoke(WINDOW_TITLEBAR_OVERLAY, { ...colors, height: TITLEBAR_OVERLAY_HEIGHT })
        .catch(() => undefined);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [settings]);
}
