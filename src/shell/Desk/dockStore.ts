import { create } from 'zustand';
import { z } from 'zod';
import { getAllApps, getApp, getTool } from '@/core/registry';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { DockVisibilitySchema, type DockVisibility, type IconId } from '@/contract';

export type DockEntryKind = 'app' | 'tool';

export const DockEntrySchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['app', 'tool']),
  hidden: z.boolean().default(false),
});
export type DockEntry = z.infer<typeof DockEntrySchema>;

export const DockConfigSchema = z.object({
  version: z.literal(1),
  entries: z.array(DockEntrySchema),
  // Older saved configs omit visibility; the Phase 8h default is Always show.
  // `.catch` also keeps saved entries usable if a hand-edited value is invalid.
  visibility: DockVisibilitySchema.catch('always'),
});
export type DockConfig = z.infer<typeof DockConfigSchema>;

export const MAX_VISIBLE_DOCK_SLOTS = 9;

export interface ResolvedDockItem {
  key: string;
  id: string;
  kind: DockEntryKind;
  label: string;
  icon: IconId;
  hidden: boolean;
  isOpen: boolean;
  isMinimized: boolean;
  isFocused: boolean;
  windowId?: string;
}

export function entryKey(entry: Pick<DockEntry, 'kind' | 'id'>): string {
  return `${entry.kind}:${entry.id}`;
}

export function buildDefaultDockEntries(): DockEntry[] {
  const appEntries: DockEntry[] = getAllApps().map((app) => ({
    id: app.id,
    kind: 'app',
    hidden: false,
  }));
  const toolEntries: DockEntry[] = getTool('calculator')
    ? [{ id: 'calculator', kind: 'tool', hidden: false }]
    : [];
  return [...appEntries, ...toolEntries];
}

export function reconcileDockEntries(saved: DockEntry[] | null): DockEntry[] {
  const allApps = getAllApps();
  if (!saved) return buildDefaultDockEntries();

  const seen = new Set<string>();
  const valid: DockEntry[] = [];
  for (const item of saved) {
    const k = entryKey(item);
    if (seen.has(k)) continue;
    if (item.kind === 'app' && !getApp(item.id)) continue;
    if (item.kind === 'tool' && !getTool(item.id)) continue;
    seen.add(k);
    valid.push({ ...item });
  }

  for (const app of allApps) {
    const k = `app:${app.id}`;
    if (!seen.has(k)) {
      seen.add(k);
      valid.push({ id: app.id, kind: 'app', hidden: false });
    }
  }
  return valid;
}

export function computeDockLayout(opts: {
  entries: DockEntry[];
  openWindows: Array<{ id: string; appId: string; toolId?: string; minimized: boolean }>;
  focusedWindowId: string | null;
}): { visible: ResolvedDockItem[]; overflow: ResolvedDockItem[] } {
  const { entries, openWindows, focusedWindowId } = opts;

  const findWin = (entry: DockEntry) =>
    entry.kind === 'app'
      ? openWindows.find((w) => w.appId === entry.id && !w.toolId)
      : openWindows.find((w) => w.appId === 'toolbox' && w.toolId === entry.id);

  const resolved: ResolvedDockItem[] = [];
  const seenKeys = new Set<string>();

  for (const entry of entries) {
    const k = entryKey(entry);
    seenKeys.add(k);
    const meta =
      entry.kind === 'app'
        ? (() => {
            const app = getApp(entry.id);
            return app ? { label: app.manifest.name, icon: app.manifest.icon } : null;
          })()
        : (() => {
            const tool = getTool(entry.id);
            return tool ? { label: tool.manifest.name, icon: tool.manifest.icon } : null;
          })();
    if (!meta) continue;
    const win = findWin(entry);
    resolved.push({
      key: k,
      id: entry.id,
      kind: entry.kind,
      label: meta.label,
      icon: meta.icon,
      hidden: entry.hidden,
      isOpen: Boolean(win),
      isMinimized: Boolean(win?.minimized),
      isFocused: Boolean(win && win.id === focusedWindowId && !win.minimized),
      windowId: win?.id,
    });
  }

  // Running unpinned popped-out tools also appear in the dock while open
  for (const win of openWindows) {
    if (win.appId === 'toolbox' && win.toolId) {
      const k = `tool:${win.toolId}`;
      if (!seenKeys.has(k)) {
        const tool = getTool(win.toolId);
        if (tool) {
          seenKeys.add(k);
          resolved.push({
            key: k,
            id: win.toolId,
            kind: 'tool',
            label: tool.manifest.name,
            icon: tool.manifest.icon,
            hidden: false,
            isOpen: true,
            isMinimized: win.minimized,
            isFocused: win.id === focusedWindowId && !win.minimized,
            windowId: win.id,
          });
        }
      }
    }
  }

  const preferredVisible = resolved.filter((item) => !item.hidden || item.isOpen);
  const visible = preferredVisible.slice(0, MAX_VISIBLE_DOCK_SLOTS);
  const visibleSet = new Set(visible.map((v) => v.key));
  const overflow = resolved.filter((item) => !visibleSet.has(item.key));

  return { visible, overflow };
}

interface DockStore {
  entries: DockEntry[];
  visibility: DockVisibility;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reconcileWithRegistry: () => void;
  pinTool: (toolId: string) => boolean;
  unpinTool: (toolId: string) => void;
  isToolPinned: (toolId: string) => boolean;
  toggleHidden: (kind: DockEntryKind, id: string) => void;
  setVisibility: (visibility: DockVisibility) => void;
  reorderEntry: (fromIndex: number, toIndex: number) => void;
  resetDock: () => void;
}

export const useDockStore = create<DockStore>((set, get) => {
  const persist = (entries: DockEntry[], visibility: DockVisibility = get().visibility) => {
    void getServices().storage.set<DockConfig>(STORAGE_KEYS.DOCK, {
      version: 1,
      entries,
      visibility,
    });
  };

  return {
    entries: [],
    visibility: 'always',
    hydrated: false,

    hydrate: async () => {
      const res = await getServices().storage.get<unknown>(STORAGE_KEYS.DOCK);
      if (!res.ok || res.value === null) {
        const defaults = buildDefaultDockEntries();
        set({ entries: defaults, visibility: 'always', hydrated: true });
        return;
      }
      const parsed = DockConfigSchema.safeParse(res.value);
      const reconciled = reconcileDockEntries(parsed.success ? parsed.data.entries : null);
      const visibility = parsed.success ? parsed.data.visibility : 'always';
      set({ entries: reconciled, visibility, hydrated: true });
      if (!parsed.success) {
        persist(reconciled, visibility);
      }
    },

    reconcileWithRegistry: () => {
      const current = get().entries;
      const next = reconcileDockEntries(current.length > 0 ? current : null);
      set({ entries: next });
    },

    pinTool: (toolId) => {
      if (!getTool(toolId)) return false;
      const entries = get().entries;
      if (entries.some((e) => e.kind === 'tool' && e.id === toolId)) {
        const next = entries.map((e) =>
          e.kind === 'tool' && e.id === toolId ? { ...e, hidden: false } : e,
        );
        set({ entries: next });
        persist(next);
        return false;
      }
      const next = [...entries, { id: toolId, kind: 'tool' as const, hidden: false }];
      set({ entries: next });
      persist(next);
      return true;
    },

    unpinTool: (toolId) => {
      const next = get().entries.filter((e) => !(e.kind === 'tool' && e.id === toolId));
      set({ entries: next });
      persist(next);
    },

    isToolPinned: (toolId) => get().entries.some((e) => e.kind === 'tool' && e.id === toolId),

    toggleHidden: (kind, id) => {
      const next = get().entries.map((e) =>
        e.kind === kind && e.id === id ? { ...e, hidden: !e.hidden } : e,
      );
      set({ entries: next });
      persist(next);
    },

    setVisibility: (visibility) => {
      set({ visibility });
      persist(get().entries, visibility);
    },

    reorderEntry: (fromIndex, toIndex) => {
      const list = [...get().entries];
      if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
        return;
      }
      const [moved] = list.splice(fromIndex, 1);
      if (!moved) return;
      list.splice(toIndex, 0, moved);
      set({ entries: list });
      persist(list);
    },

    resetDock: () => {
      const defaults = buildDefaultDockEntries();
      set({ entries: defaults });
      persist(defaults);
    },
  };
});
