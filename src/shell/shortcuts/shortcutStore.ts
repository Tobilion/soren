import { create } from 'zustand';
import { z } from 'zod';
import type { ShortcutId } from '@/core/shortcutDefaults';
import {
  createInitialBindings,
  isReservedCombo,
  normalizeCombo,
  type ShortcutBinding,
} from '@/core/shortcuts';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';

const PersistedShortcutsSchema = z.object({
  version: z.literal(1),
  overrides: z.record(z.string(), z.string()),
});

export interface RebindResult {
  ok: boolean;
  reason?: 'reserved' | 'conflict' | 'invalid';
  message?: string;
  conflictingBinding?: ShortcutBinding;
}

interface ShortcutStore {
  bindings: ShortcutBinding[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  getCombo: (id: ShortcutId) => string;
  rebind: (id: ShortcutId, rawCombo: string) => RebindResult;
  resetShortcut: (id: ShortcutId) => void;
  resetAll: () => void;
}

function persistOverrides(bindings: ShortcutBinding[]): void {
  const overrides: Record<string, string> = {};
  for (const b of bindings) {
    if (b.combo !== b.defaultCombo) {
      overrides[b.id] = b.combo;
    }
  }
  void getServices().storage.set(STORAGE_KEYS.SHORTCUTS, { version: 1, overrides });
}

export const useShortcutStore = create<ShortcutStore>((set, get) => ({
  bindings: createInitialBindings(),
  hydrated: false,

  hydrate: async () => {
    const res = await getServices().storage.get<unknown>(STORAGE_KEYS.SHORTCUTS);
    const defaults = createInitialBindings();
    if (!res.ok || res.value === null) {
      set({ bindings: defaults, hydrated: true });
      return;
    }
    const parsed = PersistedShortcutsSchema.safeParse(res.value);
    if (!parsed.success) {
      set({ bindings: defaults, hydrated: true });
      return;
    }

    const usedCombos = new Set<string>();
    const merged = defaults.map((b) => {
      const override = parsed.data.overrides[b.id];
      if (!override) {
        usedCombos.add(b.combo);
        return b;
      }
      const normalized = normalizeCombo(override);
      if (!normalized || isReservedCombo(normalized) || usedCombos.has(normalized)) {
        usedCombos.add(b.combo);
        return b;
      }
      usedCombos.add(normalized);
      return { ...b, combo: normalized };
    });

    set({ bindings: merged, hydrated: true });
  },

  getCombo: (id) => {
    const found = get().bindings.find((b) => b.id === id);
    return found?.combo ?? '';
  },

  rebind: (id, rawCombo) => {
    const normalized = normalizeCombo(rawCombo);
    if (!normalized) {
      return { ok: false, reason: 'invalid', message: 'Press a valid key combination.' };
    }
    if (isReservedCombo(normalized)) {
      return {
        ok: false,
        reason: 'reserved',
        message: `"${normalized}" is reserved by the browser and cannot be assigned.`,
      };
    }

    const conflict = get().bindings.find((b) => b.id !== id && b.combo === normalized);
    if (conflict) {
      return {
        ok: false,
        reason: 'conflict',
        message: `"${normalized}" is already bound to "${conflict.label}".`,
        conflictingBinding: conflict,
      };
    }

    const updated = get().bindings.map((b) => (b.id === id ? { ...b, combo: normalized } : b));
    set({ bindings: updated });
    persistOverrides(updated);
    return { ok: true };
  },

  resetShortcut: (id) => {
    const target = get().bindings.find((b) => b.id === id);
    if (!target) return;
    const conflict = get().bindings.find((b) => b.id !== id && b.combo === target.defaultCombo);
    if (conflict) return;
    const updated = get().bindings.map((b) => (b.id === id ? { ...b, combo: b.defaultCombo } : b));
    set({ bindings: updated });
    persistOverrides(updated);
  },

  resetAll: () => {
    const fresh = createInitialBindings();
    set({ bindings: fresh });
    persistOverrides(fresh);
  },
}));
