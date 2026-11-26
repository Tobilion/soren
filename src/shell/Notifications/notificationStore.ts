import { create } from 'zustand';
import {
  DND_CHANGED_CHANNEL,
  DND_GET_CHANNEL,
  DND_SET_CHANNEL,
  type DndState,
} from '@/contract/dnd';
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
  // In Electron, DND is owned by main (notifications.dnd.v1); the `dnd` field here
  // is kept only for the browser preview and is ignored when hydrating under IPC.
  void getServices().storage.set(STORAGE_KEYS.NOTIFICATIONS, payload);
}

function hasMainDnd(): boolean {
  return typeof window !== 'undefined' && !!window.soren;
}

async function readMainDnd(): Promise<boolean | null> {
  if (!hasMainDnd()) return null;
  try {
    const res = await window.soren.invoke<DndState>(DND_GET_CHANNEL, {});
    return res.enabled;
  } catch {
    return null;
  }
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  items: [],
  dnd: false,
  panelOpen: false,
  hydrated: false,

  hydrate: async () => {
    const [res, mainDnd] = await Promise.all([
      getServices().storage.get<unknown>(STORAGE_KEYS.NOTIFICATIONS),
      readMainDnd(),
    ]);
    if (!res.ok || res.value === null) {
      set({ items: [], dnd: mainDnd ?? false, hydrated: true });
      return;
    }
    const parsed = NotificationStoreStateSchema.safeParse(res.value);
    if (!parsed.success) {
      set({ items: [], dnd: mainDnd ?? false, hydrated: true });
      return;
    }
    set({ items: parsed.data.items, dnd: mainDnd ?? parsed.data.dnd, hydrated: true });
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
    if (hasMainDnd()) {
      void window.soren
        .invoke<DndState>(DND_SET_CHANNEL, { enabled: dnd })
        .then((res) => set({ dnd: res.enabled }))
        .catch(() => undefined);
    }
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
  // Tray toggles DND in main; keep the renderer copy in sync.
  if (hasMainDnd()) {
    window.soren.on<DndState>(DND_CHANGED_CHANNEL, (state) => {
      useNotificationStore.setState({ dnd: state.enabled });
    });
  }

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
