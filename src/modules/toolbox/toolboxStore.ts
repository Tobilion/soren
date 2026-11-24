import { create } from 'zustand';
import { getAllTools, getTool } from '@/core/registry';
import { searchIndex } from '@/core/search/searchIndex';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { eventBus } from '@/core/eventBus';

interface PersistedToolboxUi {
  favorites: string[];
  recents: string[];
  activeToolId: string | null;
}

interface ToolboxStore {
  favorites: string[];
  recents: string[];
  activeToolId: string | null;
  searchQuery: string;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setSearchQuery: (q: string) => void;
  openInlineTool: (toolId: string | null) => void;
  toggleFavorite: (toolId: string) => void;
  syncSearchProvider: () => void;
}

export const useToolboxStore = create<ToolboxStore>((set, get) => {
  const persist = () => {
    const s = get();
    void getServices().storage.set<PersistedToolboxUi>(STORAGE_KEYS.TOOLBOX_UI, {
      favorites: s.favorites,
      recents: s.recents,
      activeToolId: s.activeToolId,
    });
  };

  return {
    favorites: ['calculator', 'json-tool'],
    recents: [],
    activeToolId: null,
    searchQuery: '',
    hydrated: false,

    syncSearchProvider: () => {
      searchIndex.registerProvider({
        id: 'toolbox-tools',
        group: 'tool',
        async *index() {
          for (const t of getAllTools()) {
            yield {
              id: `tool-${t.id}`,
              group: 'tool',
              title: t.manifest.name,
              subtitle: t.manifest.description ?? t.manifest.category ?? 'Tool',
              keywords: [t.id, t.manifest.name.toLowerCase(), t.manifest.category?.toLowerCase() ?? ''],
              icon: t.manifest.icon,
              onOpen: () => {
                eventBus.emit('tool.open', { toolId: t.id, popOut: true });
              },
            };
          }
        },
      });
    },

    hydrate: async () => {
      const res = await getServices().storage.get<PersistedToolboxUi>(STORAGE_KEYS.TOOLBOX_UI);
      if (res.ok && res.value) {
        set({
          favorites: Array.isArray(res.value.favorites) ? res.value.favorites : [],
          recents: Array.isArray(res.value.recents) ? res.value.recents : [],
          activeToolId: res.value.activeToolId && getTool(res.value.activeToolId) ? res.value.activeToolId : null,
          hydrated: true,
        });
      } else {
        set({ hydrated: true });
      }
      get().syncSearchProvider();
    },

    setSearchQuery: (q) => set({ searchQuery: q }),

    openInlineTool: (toolId) => {
      if (toolId === null) {
        set({ activeToolId: null });
        persist();
        return;
      }
      if (!getTool(toolId)) return;
      set((s) => ({
        activeToolId: toolId,
        recents: [toolId, ...s.recents.filter((id) => id !== toolId)].slice(0, 8),
      }));
      persist();
    },

    toggleFavorite: (toolId) => {
      set((s) => ({
        favorites: s.favorites.includes(toolId)
          ? s.favorites.filter((id) => id !== toolId)
          : [...s.favorites, toolId],
      }));
      persist();
    },
  };
});
