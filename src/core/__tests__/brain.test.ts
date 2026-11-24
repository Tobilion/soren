import assert from 'node:assert/strict';
import { beforeEach, test } from 'vitest';
import { WorkspacesStateSchema } from '@/contract';
import { clearAppRegistry, registerApp } from '@/core/registry';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { SearchIndex } from '@/core/search/searchIndex';
import { DEFAULT_SHORTCUTS } from '@/core/shortcutDefaults';
import { createMockSearchProviders } from '@/services/search/searchProviders.mock';
import { DEFAULT_CANVAS } from '@/shell/layout/layoutMath';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import {
  connectNotificationToastBridge,
  useNotificationStore,
} from '@/shell/Notifications/notificationStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { pushToast, useToastStore } from '@/ui/primitives/Toast';

beforeEach(() => {
  clearAppRegistry();
  useShortcutStore.getState().resetAll();
  useNotificationStore.setState({ items: [], dnd: false, panelOpen: false });
  useToastStore.getState().clearAll();
  connectNotificationToastBridge();
});

test('SearchIndex benchmarks 10 queries across >= 300 docs under 100ms and isolates failing providers', async () => {
  const index = new SearchIndex();
  const opened: string[] = [];
  for (const p of createMockSearchProviders({ openApp: (id) => opened.push(id) })) {
    index.registerProvider(p);
  }
  index.registerProvider({
    id: 'scenes-test',
    group: 'scene',
    async *index() {
      yield {
        id: 'sc-study',
        group: 'scene',
        title: 'Study mode',
        subtitle: 'Open Notes + Flashcards',
      };
    },
  });

  await index.rebuild();
  const queries = [
    'stu',
    'csc 301',
    'oja',
    'avl',
    'mtn',
    'netpulse',
    'lagos',
    'eng 204',
    'sqlite',
    'due',
  ];
  const timings: Array<{ q: string; ms: number; hits: number }> = [];
  for (const q of queries) {
    const res = await index.query(q, { limitPerGroup: 5 });
    assert.ok(res.totalDocs >= 300, `Expected >= 300 indexed docs, got ${res.totalDocs}`);
    assert.ok(res.elapsedMs < 100, `Query "${q}" took ${res.elapsedMs} ms (>= 100ms)`);
    timings.push({ q, ms: res.elapsedMs, hits: res.hits.length });
  }
  console.log('[SearchTiming-10]', JSON.stringify(timings));

  index.registerProvider({
    id: 'broken-provider',
    group: 'tool',
    async *index() {
      if (Date.now() < 0) {
        yield { id: 'never', group: 'tool', title: 'never' };
      }
      throw new Error('simulated provider outage');
    },
  });
  await index.rebuild();
  const withFailure = await index.query('stu', { limitPerGroup: 5 });
  assert.equal(withFailure.failedProviders.length, 1);
  assert.equal(withFailure.failedProviders[0]!.id, 'broken-provider');
});

test('shortcutStore rejects conflicts and browser-reserved shortcuts', () => {
  const store = useShortcutStore.getState();
  const paletteCombo = DEFAULT_SHORTCUTS.find((s) => s.id === 'palette.open')!.combo;

  const conflictRes = store.rebind('home.show', paletteCombo);
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.reason, 'conflict');

  const reservedRes = store.rebind('home.show', 'Ctrl+R');
  assert.equal(reservedRes.ok, false);
  assert.equal(reservedRes.reason, 'reserved');

  const okRes = store.rebind('home.show', 'Alt+J');
  assert.equal(okRes.ok, true);
  assert.equal(useShortcutStore.getState().getCombo('home.show'), 'Alt+J');

  store.resetShortcut('home.show');
  assert.equal(useShortcutStore.getState().getCombo('home.show'), 'Alt+H');
});

test('sceneStore runs seeded Study mode and continues safely when one scene app is missing', async () => {
  const openedApps: string[] = [];
  registerApp({
    id: 'notes',
    manifest: {
      name: 'Notes',
      icon: 'notes',
      version: '0.1.0',
      accentHue: 25,
      defaultSize: { w: 500, h: 400 },
      minSize: { w: 300, h: 200 },
      permissions: ['storage'],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {},
      onSuspend: () => {},
      onResume: () => {},
      onDispose: () => {},
    },
  });

  const created = useSceneStore.getState().createScene({
    name: 'Resilience Test',
    icon: 'sparkles',
    actions: [
      { type: 'openApp', appId: 'missing-app' },
      { type: 'openApp', appId: 'notes' },
    ],
  });

  const res = await useSceneStore.getState().runScene(created.id, (id) => openedApps.push(id));
  assert.equal(res.completedActions, 1);
  assert.equal(res.warnings.length, 1);
  assert.deepEqual(openedApps, ['notes'], 'Should skip missing app gracefully and continue scene');
  useSceneStore.getState().deleteScene(created.id);
});

test('toasts stack, deduplicate identical messages, and suppress popups during DND', () => {
  pushToast({ title: 'First toast', description: 'Alpha', tone: 'info' });
  pushToast({ title: 'Second toast', description: 'Beta', tone: 'ok' });
  pushToast({ title: 'First toast', description: 'Alpha', tone: 'info' });
  assert.equal(useToastStore.getState().toasts.length, 2, 'Duplicate toast must be deduped');

  useNotificationStore.getState().setDnd(true);
  pushToast({ title: 'Silenced alert', description: 'Logged only', tone: 'warn' });
  assert.equal(useToastStore.getState().toasts.length, 2, 'Popup suppressed during DND');
  assert.ok(
    useNotificationStore.getState().items.some((i) => i.title === 'Silenced alert'),
    'DND alert still recorded in NotificationCenter',
  );
});

test('workspace restore drops unregistered apps safely with warning and rejects invalid snapshots', () => {
  registerApp({
    id: 'notes',
    manifest: {
      name: 'Notes',
      icon: 'notes',
      version: '0.1.0',
      accentHue: 25,
      defaultSize: { w: 500, h: 400 },
      minSize: { w: 300, h: 200 },
      permissions: ['storage'],
      identity: { headerStyle: 'plain', surface: 'default' },
    },
    Window: () => null,
    lifecycle: {
      onActivate: () => {},
      onSuspend: () => {},
      onResume: () => {},
      onDispose: () => {},
    },
  });

  useLayoutStore.setState({ canvas: DEFAULT_CANVAS });
  const okRestore = useLayoutStore.getState().restoreWorkspaceSnapshot({
    id: 'ws-ghost-test',
    name: 'Ghost Test',
    focusedWindowId: 'win-ghost',
    windows: [
      {
        id: 'win-ghost',
        appId: 'unregistered-ghost-app',
        x: 60,
        y: 60,
        w: 400,
        h: 300,
        z: 2,
        mode: 'normal',
        minimized: false,
        workspaceId: 'ws-ghost-test',
      },
      {
        id: 'win-notes-ok',
        appId: 'notes',
        x: 120,
        y: 80,
        w: 500,
        h: 400,
        z: 1,
        mode: 'normal',
        minimized: false,
        workspaceId: 'ws-ghost-test',
      },
    ],
  });
  assert.equal(okRestore, true);
  assert.equal(useLayoutStore.getState().windows.length, 1);
  assert.equal(useLayoutStore.getState().windows[0]!.appId, 'notes');
  assert.equal(useLayoutStore.getState().focusedWindowId, 'win-notes-ok');
  assert.ok(useToastStore.getState().toasts.some((t) => /unregistered/i.test(t.description ?? '')));

  const badRestore = useLayoutStore.getState().restoreWorkspaceSnapshot({ invalid: true });
  assert.equal(badRestore, false);

  const corruptWorkspaces = WorkspacesStateSchema.safeParse({
    version: 1,
    workspaces: 'bad-payload',
  });
  assert.equal(corruptWorkspaces.success, false);
});
