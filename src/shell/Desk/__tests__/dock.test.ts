import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/core/storage';
import { registerAllApps } from '@/modules/registerAll';
import { getServices, resetServices, setServices } from '@/services';
import { MockStorageService } from '@/services/storage/storage.mock';
import {
  buildDockItemMenuSpecs,
  isDockContextMenuShortcut,
  resolveDockKeyAction,
} from '../dockKeyboard';
import { computeDockLayout, reconcileDockEntries, useDockStore } from '../dockStore';

describe('Dock Store & overflow reconciliation', () => {
  beforeEach(() => {
    resetServices();
    registerAllApps();
  });

  it('drops unknown IDs, appends missing apps, and includes calculator pinned by default', async () => {
    const storage = new MockStorageService();
    await storage.set(STORAGE_KEYS.DOCK, {
      version: 1,
      entries: [
        { id: 'notes', kind: 'app', hidden: false },
        { id: 'nonexistent-app', kind: 'app', hidden: false },
        { id: 'phantom-tool', kind: 'tool', hidden: false },
      ],
    });
    setServices({ storage });

    await useDockStore.getState().hydrate();
    const entries = useDockStore.getState().entries;
    expect(entries.some((e) => e.id === 'nonexistent-app')).toBe(false);
    expect(entries.some((e) => e.id === 'phantom-tool')).toBe(false);
    expect(entries.some((e) => e.id === 'reminders' && e.kind === 'app')).toBe(true);

    // Fresh seed has calculator pinned by default
    const fresh = reconcileDockEntries(null);
    expect(fresh.some((e) => e.id === 'calculator' && e.kind === 'tool')).toBe(true);
    expect(await getServices().storage.get(STORAGE_KEYS.DOCK)).toBeDefined();
  });

  it('defaults visibility to always for older configs and persists an explicit choice', async () => {
    const storage = new MockStorageService();
    await storage.set(STORAGE_KEYS.DOCK, { version: 1, entries: [] });
    setServices({ storage });

    await useDockStore.getState().hydrate();
    expect(useDockStore.getState().visibility).toBe('always');

    useDockStore.getState().setVisibility('auto-hide');
    expect(useDockStore.getState().visibility).toBe('auto-hide');

    const saved = await storage.get<{ visibility?: string }>(STORAGE_KEYS.DOCK);
    expect(saved.ok && saved.value?.visibility).toBe('auto-hide');
  });

  it('caps visible items at 9, pushes extras to overflow, and keeps hidden items visible while running', () => {
    const entries = Array.from({ length: 11 }, (_, i) => ({
      id: i === 0 ? 'notes' : i === 1 ? 'reminders' : i === 2 ? 'flashcards' : 'toolbox',
      kind: 'app' as const,
      hidden: i === 1,
    }));
    // De-duplicate test via direct entries with distinct tool IDs
    const fullEntries = [
      { id: 'notes', kind: 'app' as const, hidden: false },
      { id: 'reminders', kind: 'app' as const, hidden: true },
      { id: 'flashcards', kind: 'app' as const, hidden: false },
      { id: 'toolbox', kind: 'app' as const, hidden: false },
      { id: 'network', kind: 'app' as const, hidden: false },
      { id: 'console', kind: 'app' as const, hidden: false },
      { id: 'settings', kind: 'app' as const, hidden: false },
      { id: 'calculator', kind: 'tool' as const, hidden: false },
      { id: 'json-tool', kind: 'tool' as const, hidden: false },
      { id: 'regex-tester', kind: 'tool' as const, hidden: false },
      { id: 'color-picker', kind: 'tool' as const, hidden: false },
    ];
    expect(entries.length).toBeGreaterThan(9);

    const layout = computeDockLayout({
      entries: fullEntries,
      openWindows: [{ id: 'w-rem', appId: 'reminders', minimized: false }],
      focusedWindowId: 'w-rem',
    });

    expect(layout.visible).toHaveLength(9);
    // Reminders is hidden in config, but running so it stays visible
    expect(layout.visible.some((v) => v.id === 'reminders')).toBe(true);
    expect(layout.overflow.length).toBe(2);
  });

  it('opens focused dock item menu on Shift+F10 and ContextMenu key with Open and Unpin or Hide', () => {
    expect(isDockContextMenuShortcut({ key: 'F10', shiftKey: true })).toBe(true);
    expect(isDockContextMenuShortcut({ key: 'f10', shiftKey: true })).toBe(true);
    expect(isDockContextMenuShortcut({ key: 'ContextMenu' })).toBe(true);
    expect(isDockContextMenuShortcut({ key: 'F10', shiftKey: false })).toBe(false);
    expect(isDockContextMenuShortcut({ key: 'F10', shiftKey: true, ctrlKey: true })).toBe(false);

    expect(
      resolveDockKeyAction({
        event: { key: 'F10', shiftKey: true },
        focusedIndex: 2,
        totalButtons: 8,
        focusedItemKey: 'tool:calculator',
      }),
    ).toEqual({ type: 'open-menu', itemKey: 'tool:calculator' });

    expect(
      resolveDockKeyAction({
        event: { key: 'ContextMenu' },
        focusedIndex: 1,
        totalButtons: 8,
        focusedItemKey: 'app:notes',
      }),
    ).toEqual({ type: 'open-menu', itemKey: 'app:notes' });

    expect(
      resolveDockKeyAction({
        event: { key: 'ArrowLeft' },
        focusedIndex: 0,
        totalButtons: 8,
        focusedItemKey: null,
      }),
    ).toEqual({ type: 'move-focus', nextIndex: 7 });

    expect(buildDockItemMenuSpecs({ kind: 'tool', isFocused: false, hidden: false })).toEqual([
      { id: 'open', label: 'Open' },
      { id: 'unpin', label: 'Unpin from dock' },
    ]);

    expect(buildDockItemMenuSpecs({ kind: 'app', isFocused: false, hidden: false })).toEqual([
      { id: 'open', label: 'Open' },
      { id: 'hide', label: 'Hide from dock' },
    ]);
  });
});
