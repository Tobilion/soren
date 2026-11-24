import { create } from 'zustand';
import {
  NotificationStoreStateSchema,
  type NotificationItem,
  type NotificationStoreState,
} from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { registerToastBridge, type ToastTone } from '@/ui/primitives/Toast';

interface NotificationStore {
  items: NotificationItem[];
  dnd: boolean;
  panelOpen: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  pushNotification: (input: {
    title: string;
    description?: string;
    tone?: ToastTone;
    source?: string;
    actionLabel?: string;
  }) => void;
  setDnd: (dnd: boolean) => void;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
}

function persistState(dnd: boolean, items: NotificationItem[]): void {
  const payload: NotificationStoreState = {
    version: 1,
    dnd,
    items: items.slice(0, 60),
  };
  void getServices().storage.set(STORAGE_KEYS.NOTIFICATIONS, payload);
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  items: [],
  dnd: false,
  panelOpen: false,
  hydrated: false,

  hydrate: async () => {
    const res = await getServices().storage.get<unknown>(STORAGE_KEYS.NOTIFICATIONS);
    if (!res.ok || res.value === null) {
      set({ items: [], dnd: false, hydrated: true });
      return;
    }
    const parsed = NotificationStoreStateSchema.safeParse(res.value);
    if (!parsed.success) {
      set({ items: [], dnd: false, hydrated: true });
      return;
    }
    set({ items: parsed.data.items, dnd: parsed.data.dnd, hydrated: true });
  },

  pushNotification: (input) => {
    const item: NotificationItem = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: input.title,
      description: input.description,
      tone: input.tone ?? 'info',
      createdAt: Date.now(),
      read: false,
      source: input.source,
      actionLabel: input.actionLabel,
    };
    const state = get();
    const last = state.items[0];
    if (last && last.title === item.title && last.description === item.description && !last.read) {
      return;
    }
    const next = [item, ...state.items].slice(0, 60);
    set({ items: next });
    persistState(state.dnd, next);
  },

  setDnd: (dnd) => {
    set({ dnd });
    persistState(dnd, get().items);
  },

  setPanelOpen: (panelOpen) => set({ panelOpen }),

  togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),

  markRead: (id) => {
    const next = get().items.map((item) => (item.id === id ? { ...item, read: true } : item));
    set({ items: next });
    persistState(get().dnd, next);
  },

  markAllRead: () => {
    const next = get().items.map((item) => ({ ...item, read: true }));
    set({ items: next });
    persistState(get().dnd, next);
  },

  clearAll: () => {
    set({ items: [] });
    persistState(get().dnd, []);
  },
}));

export function connectNotificationToastBridge(): void {
  registerToastBridge({
    shouldSuppressPopup: (toast) => {
      if (!useNotificationStore.getState().dnd) return false;
      return toast.priority !== 'high' && toast.priority !== 'alarm';
    },
    onToastPushed: (toast) => {
      useNotificationStore.getState().pushNotification({
        title: toast.title,
        description: toast.description,
        tone: toast.tone,
        source: toast.source ?? 'shell',
        actionLabel: toast.actionLabel,
      });
    },
  });
}
