import { create } from 'zustand';
import {
  WindowSettingsSchema,
  type LaunchSizePreset,
  type ResolvedWindowChromeStyle,
  type WindowChromeStyle,
  type WindowSettings,
} from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { pushToast } from '@/ui/primitives';
import { CHROME_STYLES, resolveWindowChromeStyle, type ChromeStyleSpec } from './chromeStyles';

export const DEFAULT_WINDOW_SETTINGS: WindowSettings = {
  version: 1,
  style: 'mac',
  snapEnabled: true,
  snapTolerancePx: 24,
  launchSize: 'comfortable',
};

interface WindowSettingsStore {
  settings: WindowSettings;
  resolvedStyle: ResolvedWindowChromeStyle;
  loaded: boolean;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  hydrate: () => Promise<void>;
  setStyle: (style: WindowChromeStyle) => void;
  setSnapEnabled: (enabled: boolean) => void;
  setSnapTolerancePx: (px: number) => void;
  setLaunchSize: (size: LaunchSizePreset) => void;
  restoreFromBackup: (raw: unknown) => boolean;
  resetWindowSettings: () => void;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
const radiusListeners = new Set<(styleDefaultRadiusPx: number) => void>();

export function onChromeStyleRadiusChange(fn: (styleDefaultRadiusPx: number) => void): () => void {
  radiusListeners.add(fn);
  return () => radiusListeners.delete(fn);
}

function resolveCurrentStyle(preference: WindowChromeStyle): ResolvedWindowChromeStyle {
  return resolveWindowChromeStyle(
    preference,
    () => getServices().platform.getOS(),
    () => typeof navigator !== 'undefined',
  );
}

function applyChromeToDom(resolved: ResolvedWindowChromeStyle, notify = true): void {
  const spec = CHROME_STYLES[resolved];
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-chrome-style', resolved);
    document.documentElement.style.setProperty('--chrome-height', `${spec.titleBarHeightPx}px`);
  }
  if (notify) {
    for (const listener of radiusListeners) {
      listener(spec.defaultRadiusPx);
    }
  }
}

function scheduleSave(settings: WindowSettings): void {
  if (persistTimer) clearTimeout(persistTimer);
  useWindowSettingsStore.setState({ saveStatus: 'saving' });
  persistTimer = setTimeout(async () => {
    const res = await getServices().storage.set(STORAGE_KEYS.WINDOWS, settings);
    if (!res.ok) {
      useWindowSettingsStore.setState({ saveStatus: 'error' });
      pushToast({
        title: 'Failed to save window settings',
        description: res.error.message,
        tone: 'danger',
      });
      return;
    }
    useWindowSettingsStore.setState({ saveStatus: 'saved' });
  }, 200);
}

function updateSettings(updater: (prev: WindowSettings) => WindowSettings): void {
  const prev = useWindowSettingsStore.getState().settings;
  const next = updater(prev);
  const resolved = resolveCurrentStyle(next.style);
  applyChromeToDom(resolved);
  useWindowSettingsStore.setState({ settings: next, resolvedStyle: resolved });
  scheduleSave(next);
}

export const useWindowSettingsStore = create<WindowSettingsStore>((set) => ({
  settings: DEFAULT_WINDOW_SETTINGS,
  resolvedStyle: resolveCurrentStyle(DEFAULT_WINDOW_SETTINGS.style),
  loaded: false,
  saveStatus: 'idle',

  hydrate: async () => {
    const res = await getServices().storage.get<unknown>(STORAGE_KEYS.WINDOWS);
    if (!res.ok) {
      const resolved = resolveCurrentStyle(DEFAULT_WINDOW_SETTINGS.style);
      applyChromeToDom(resolved);
      set({ settings: DEFAULT_WINDOW_SETTINGS, resolvedStyle: resolved, loaded: true });
      pushToast({
        title:
          res.error.code === 'INVALID'
            ? 'Invalid window settings reset'
            : 'Using default window settings',
        description: res.error.message,
        tone: 'warn',
      });
      return;
    }

    if (res.value === null) {
      const resolved = resolveCurrentStyle(DEFAULT_WINDOW_SETTINGS.style);
      applyChromeToDom(resolved);
      set({ settings: DEFAULT_WINDOW_SETTINGS, resolvedStyle: resolved, loaded: true });
      return;
    }

    const parsed = WindowSettingsSchema.safeParse(res.value);
    if (!parsed.success) {
      const resolved = resolveCurrentStyle(DEFAULT_WINDOW_SETTINGS.style);
      applyChromeToDom(resolved);
      set({ settings: DEFAULT_WINDOW_SETTINGS, resolvedStyle: resolved, loaded: true });
      pushToast({
        title: 'Invalid window settings reset',
        description: 'Restored default Mac window chrome safely.',
        tone: 'warn',
      });
      return;
    }

    const resolved = resolveCurrentStyle(parsed.data.style);
    applyChromeToDom(resolved);
    set({ settings: parsed.data, resolvedStyle: resolved, loaded: true });
  },

  setStyle: (style) => updateSettings((prev) => ({ ...prev, style })),
  setSnapEnabled: (snapEnabled) => updateSettings((prev) => ({ ...prev, snapEnabled })),
  setSnapTolerancePx: (snapTolerancePx) =>
    updateSettings((prev) => ({
      ...prev,
      snapTolerancePx: Math.min(64, Math.max(8, Math.round(snapTolerancePx))),
    })),
  setLaunchSize: (launchSize) => updateSettings((prev) => ({ ...prev, launchSize })),

  restoreFromBackup: (raw) => {
    const parsed = WindowSettingsSchema.safeParse(raw);
    if (!parsed.success) return false;
    updateSettings(() => parsed.data);
    return true;
  },

  resetWindowSettings: () => updateSettings(() => DEFAULT_WINDOW_SETTINGS),
}));

export function getActiveChromeSpec(): ChromeStyleSpec {
  return CHROME_STYLES[useWindowSettingsStore.getState().resolvedStyle];
}

export function getWindowSettingsSnapshot(): WindowSettings {
  return useWindowSettingsStore.getState().settings;
}
