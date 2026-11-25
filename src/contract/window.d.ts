// Window typing (Phase 6b).
//
// The preload exposes the typed API as `window.soren` (see `src/preload/preload.ts`);
// renderer code uses `window.soren` directly.

import type { WindowSorenApi } from './ipc';

declare global {
  interface Window {
    soren: WindowSorenApi;
  }
}

export {};
