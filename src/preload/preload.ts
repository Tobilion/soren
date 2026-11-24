// Soren renderer preload (Electron rule 5 of Phase 6a).
//
// Minimal for 6a: exposes a typed `window.soren` global. The full typed IPC
// bridge is built in 6b (`src/contract/ipc.ts`, channels + Zod schemas).
// IMPORTANT: no privileged work here — everything goes through `ipcRenderer`
// in later phases; renderer never receives Node APIs.

import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('soren', {
  /** Electron version string — set by the main process (stable across dev/prod). */
  electronVersion: process.versions.electron,
});

export interface WindowSorenGlobal {
  readonly electronVersion: string;
}
