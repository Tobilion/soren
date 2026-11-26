// Renderer projection of main-process service statuses (Phase 6g).
// The supervisor is the only owner; this store hydrates over IPC and mirrors the
// `services:watch` stream. Without Electron (browser preview) everything is ready.

import { create } from 'zustand';
import {
  SERVICES_RETRY_CHANNEL,
  SERVICES_STATUS_CHANNEL,
  SERVICES_WATCH_CHANNEL,
  SUPERVISED_SERVICE_IDS,
  type ServiceStatus,
} from '@/contract/serviceStatus';

interface ServiceStatusStore {
  statuses: ServiceStatus[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  retry: (id: string) => void;
}

let unsubscribe: (() => void) | null = null;

export const useServiceStatusStore = create<ServiceStatusStore>((set) => ({
  statuses: [],
  hydrated: false,

  hydrate: async () => {
    if (typeof window === 'undefined' || !window.soren) {
      // Browser preview: no main process, no engines to boot.
      set({
        statuses: SUPERVISED_SERVICE_IDS.map((id) => ({
          id,
          state: 'ready',
          since: Date.now(),
          retryable: false,
        })),
        hydrated: true,
      });
      return;
    }
    if (unsubscribe) return;

    unsubscribe = window.soren.on<ServiceStatus[]>(SERVICES_WATCH_CHANNEL, (statuses) => {
      set({ statuses, hydrated: true });
    });
    try {
      const statuses = await window.soren.invoke<ServiceStatus[]>(SERVICES_STATUS_CHANNEL, {});
      set({ statuses, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  retry: (id) => {
    if (typeof window !== 'undefined' && window.soren) {
      void window.soren.invoke(SERVICES_RETRY_CHANNEL, { id });
    }
  },
}));

export function getServiceStatus(id: string): ServiceStatus | undefined {
  return useServiceStatusStore.getState().statuses.find((status) => status.id === id);
}
