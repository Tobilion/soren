// Do-not-disturb controller (Phase 6e, item 5).
//
// Main is the single owner of DND: it persists the flag, serves `dnd:get`/`dnd:set`
// over IPC, and notifies listeners (tray menu + renderer) when the value changes.
// The renderer's copy is a projection; it never persists DND itself.

import { DND_GET_CHANNEL, DND_SET_CHANNEL, DND_CHANGED_CHANNEL, type DndState } from '@/contract/dnd';
import type { StorageService } from '@/contract/services';
import { STORAGE_KEYS } from '@/core/storage';
import { registerIpcHandlers, type RegisterIpcOptions } from '../ipc/ipcMainBridge';

export interface DndController {
  isEnabled(): boolean;
  setEnabled(enabled: boolean): Promise<DndState>;
  onChange(listener: (enabled: boolean) => void): () => void;
}

export async function createDndController(storage: StorageService): Promise<DndController> {
  const stored = await storage.get<boolean>(STORAGE_KEYS.DND);
  let enabled = stored.ok && stored.value === true;
  const listeners = new Set<(enabled: boolean) => void>();

  return {
    isEnabled: () => enabled,
    async setEnabled(next) {
      enabled = next;
      await storage.set(STORAGE_KEYS.DND, next);
      for (const listener of listeners) listener(next);
      return { enabled: next };
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function registerDndIpcHandlers(
  controller: DndController,
  options: Pick<RegisterIpcOptions, 'ipcMain'> = {},
): void {
  registerIpcHandlers(
    {
      [DND_GET_CHANNEL]: async () => ({ enabled: controller.isEnabled() }),
      [DND_SET_CHANNEL]: (input) => controller.setEnabled((input as DndState).enabled),
    },
    { ipcMain: options.ipcMain, appPermissions: new Set<'notifications'>(['notifications']) },
  );
}

/** Broadcast a DND change to the renderer (main -> preload -> UI). */
export function sendDndChanged(
  send: (channel: string, payload: DndState) => void,
  enabled: boolean,
): void {
  send(DND_CHANGED_CHANNEL, { enabled });
}
