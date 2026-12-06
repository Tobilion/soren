// Soren renderer preload (Electron rule 5 + Phase 6b).
//
// Minimal for 6a: exposes a typed `window.soren` global (see `src/contract/ipc.ts`).
// IMPORTANT: no privileged work here — everything goes through `ipcRenderer`; the
// renderer never receives Node APIs, and every message is Zod-validated in both
// directions (main side: `src/main/ipc/ipcMainBridge.ts`).

import { contextBridge, ipcRenderer } from 'electron';
import { validateChannelOutput, type WindowSorenApi } from '@/contract/ipc';
// Registers the main -> renderer event channels (Phase 6e items 3 and 5).
import '@/contract/reminderAction';
import '@/contract/dnd';
import '@/contract/serviceStatus';
import '@/contract/scheduler';
import '@/contract/networkEngine';
import '@/contract/consoleEngine';
import '@/contract/windowChrome';
import '@/contract/flashcardsImport';
import '@/contract/powerSecrets';
import '@/contract/powerPorts';
import '@/contract/powerLogs';
import '@/contract/powerLauncher';

const api: WindowSorenApi = {
  electronVersion: process.versions.electron,
  invoke: async (channel, input) => validateChannelOutput(channel, await ipcRenderer.invoke(channel, input)),
  on: (channel, cb) => {
    // ipcRenderer listeners receive (event, ...args): the first argument is the
    // Electron event object, not the payload sent by main.
    const listener = (_event: unknown, payload: unknown) => cb(validateChannelOutput(channel, payload));
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
};

contextBridge.exposeInMainWorld('soren', api);
