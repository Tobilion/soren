import { create } from 'zustand';
import { z } from 'zod';
import { SceneSchema, type Scene } from '@/contract';
import { commandRegistry } from '@/core/commands';
import { eventBus } from '@/core/eventBus';
import { getApp, getTool } from '@/core/registry';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { useNotificationStore } from '@/shell/Notifications/notificationStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { pushToast } from '@/ui/primitives';

export const SEED_SCENES: Scene[] = [
  {
    id: 'study-mode',
    name: 'Study mode',
    icon: 'flashcards',
    description:
      'Open Flashcards and Notes, start a 25-minute focus timer, and silence pop-up toasts.',
    actions: [
      { type: 'openApp', appId: 'flashcards' },
      { type: 'openApp', appId: 'notes' },
      { type: 'startTimer', label: 'Study focus', minutes: 25 },
      {
        type: 'showToast',
        title: 'Study mode active',
        description: '25-min timer started · DND enabled',
        tone: 'ok',
      },
    ],
  },
  {
    id: 'dev-mode',
    name: 'Dev mode',
    icon: 'console',
    description: 'Open Console and Network monitor for local development diagnostics.',
    actions: [
      { type: 'openApp', appId: 'console' },
      { type: 'openApp', appId: 'network' },
      {
        type: 'showToast',
        title: 'Dev mode ready',
        description: 'Console and Network workspace active.',
        tone: 'info',
      },
    ],
  },
];

const ScenesPayloadSchema = z.object({
  version: z.literal(1),
  scenes: z.array(SceneSchema).min(1),
});

export interface ActiveSceneTimer {
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  startedAt: number;
}

interface SceneStore {
  scenes: Scene[];
  activeTimer: ActiveSceneTimer | null;
  runningSceneId: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  createScene: (scene: Omit<Scene, 'id'>) => Scene;
  updateScene: (id: string, patch: Partial<Omit<Scene, 'id'>>) => void;
  deleteScene: (id: string) => void;
  duplicateScene: (id: string) => Scene | null;
  reorderScene: (id: string, direction: 'up' | 'down') => void;
  runScene: (
    id: string,
    openAppFn?: (appId: string) => void,
  ) => Promise<{ completedActions: number; warnings: string[] }>;
  stopTimer: () => void;
  tickTimer: () => void;
}

function persistScenes(scenes: Scene[]): void {
  void getServices().storage.set(STORAGE_KEYS.SCENES, { version: 1, scenes });
}

export const useSceneStore = create<SceneStore>((set, get) => ({
  scenes: SEED_SCENES,
  activeTimer: null,
  runningSceneId: null,
  hydrated: false,

  hydrate: async () => {
    const res = await getServices().storage.get<unknown>(STORAGE_KEYS.SCENES);
    if (!res.ok || res.value === null) {
      set({ scenes: SEED_SCENES, hydrated: true });
      return;
    }
    const parsed = ScenesPayloadSchema.safeParse(res.value);
    if (!parsed.success) {
      set({ scenes: SEED_SCENES, hydrated: true });
      return;
    }
    set({ scenes: parsed.data.scenes, hydrated: true });
  },

  createScene: (input) => {
    const scene: Scene = {
      ...input,
      id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    const next = [...get().scenes, scene];
    set({ scenes: next });
    persistScenes(next);
    return scene;
  },

  updateScene: (id, patch) => {
    const next = get().scenes.map((s) => (s.id === id ? { ...s, ...patch } : s));
    set({ scenes: next });
    persistScenes(next);
  },

  deleteScene: (id) => {
    const next = get().scenes.filter((s) => s.id !== id);
    set({ scenes: next });
    persistScenes(next);
  },

  duplicateScene: (id) => {
    const src = get().scenes.find((s) => s.id === id);
    if (!src) return null;
    const copy: Scene = {
      ...src,
      id: `scene-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${src.name} (copy)`,
      actions: [...src.actions],
    };
    const next = [...get().scenes, copy];
    set({ scenes: next });
    persistScenes(next);
    return copy;
  },

  reorderScene: (id, direction) => {
    const list = [...get().scenes];
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const item = list[idx]!;
    list.splice(idx, 1);
    list.splice(targetIdx, 0, item);
    set({ scenes: list });
    persistScenes(list);
  },

  runScene: async (id, openAppFn) => {
    const scene = get().scenes.find((s) => s.id === id);
    if (!scene) {
      pushToast({
        title: 'Scene not found',
        description: `No scene matches "${id}".`,
        tone: 'warn',
      });
      return { completedActions: 0, warnings: [`Missing scene "${id}"`] };
    }

    set({ runningSceneId: id });
    eventBus.emit('scene.run', { sceneId: id });

    // Study mode enables Do Not Disturb so focus isn't interrupted by pop-ups
    if (id === 'study-mode' || scene.name.toLowerCase().includes('study')) {
      useNotificationStore.getState().setDnd(true);
    }

    let completedActions = 0;
    const warnings: string[] = [];

    for (const action of scene.actions) {
      if (action.type === 'openApp') {
        if (!getApp(action.appId)) {
          const msg = `App "${action.appId}" is missing — skipped.`;
          warnings.push(msg);
          pushToast({ title: `${scene.name} warning`, description: msg, tone: 'warn' });
          continue;
        }
        if (openAppFn) openAppFn(action.appId);
        else eventBus.emit('window.open', { appId: action.appId });
        completedActions += 1;
      } else if (action.type === 'openTool') {
        const tool = getTool(action.toolId);
        if (!tool) {
          const msg = `Tool "${action.toolId}" is unavailable — skipped.`;
          warnings.push(msg);
          pushToast({ title: `${scene.name} warning`, description: msg, tone: 'warn' });
          continue;
        }
        eventBus.emit('tool.open', { toolId: tool.id });
        completedActions += 1;
      } else if (action.type === 'setTheme') {
        useThemeStore.getState().setThemeId(action.themeId);
        if (action.accentId) {
          useThemeStore.getState().setAccentId(action.accentId);
        }
        completedActions += 1;
      } else if (action.type === 'startTimer') {
        useFocusRuntime.getState().startSession({
          label: action.label || 'Study',
          kind: 'study',
          plannedMs: Math.round(action.minutes * 60_000),
          forceSwitch: true,
        });
        completedActions += 1;
      } else if (action.type === 'runCommand') {
        const ok = await commandRegistry.execute(action.commandId);
        if (!ok) {
          const msg = `Command "${action.commandId}" not registered — skipped.`;
          warnings.push(msg);
          pushToast({ title: `${scene.name} warning`, description: msg, tone: 'warn' });
          continue;
        }
        completedActions += 1;
      } else if (action.type === 'wait') {
        await new Promise((resolve) => setTimeout(resolve, action.seconds * 1000));
        completedActions += 1;
      } else if (action.type === 'showToast') {
        pushToast({
          title: action.title,
          description: action.description,
          tone: action.tone,
          source: `scene:${scene.name}`,
        });
        completedActions += 1;
      }
    }

    set({ runningSceneId: null });
    return { completedActions, warnings };
  },

  stopTimer: () => {
    useFocusRuntime.getState().completeSession();
    set({ activeTimer: null });
  },

  tickTimer: () => {
    set({ activeTimer: null });
  },
}));
