import { create } from 'zustand';
import {
  AppearanceSettingsSchema,
  type AccentId,
  type AnimationLevel,
  type AppearanceSettings,
  type GlassTier,
  type ThemeFile,
  type ThemeId,
} from '@/contract';
import { eventBus } from '@/core/eventBus';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { getActiveChromeSpec, onChromeStyleRadiusChange } from '@/shell/chrome/windowSettingsStore';
import { pushToast } from '@/ui/primitives';
import { applyAppearanceToDom } from './ThemeEngine';
import { DEFAULT_APPEARANCE } from './presets';

interface ThemeStore {
  settings: AppearanceSettings;
  loaded: boolean;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  lastError: string | null;
  hydrate: () => Promise<void>;
  setThemeId: (themeId: ThemeId) => void;
  setAccentId: (accentId: AccentId) => void;
  setGlass: (glass: GlassTier) => void;
  setReduceTransparency: (reduce: boolean) => void;
  setRadiusPx: (radiusPx: number) => void;
  clearRadiusOverride: () => void;
  setDensity: (density: number) => void;
  setAnimation: (animation: AnimationLevel) => void;
  setHomeLayer: (homeLayer: AppearanceSettings['homeLayer']) => void;
  setHomeMouse: (homeMouse: AppearanceSettings['homeMouse']) => void;
  setHomeDensity: (homeDensity: AppearanceSettings['homeDensity']) => void;
  setHomeIdleMotion: (homeIdleMotion: boolean) => void;
  setHomeIntro: (homeIntro: AppearanceSettings['homeIntro']) => void;
  markHomeIntroPlayed: (dateIso: string) => void;
  setDisplayName: (displayName: string) => void;
  importCustomTheme: (theme: ThemeFile) => void;
  clearCustomTheme: () => void;
  restoreAppearanceFromBackup: (raw: unknown) => boolean;
  resetAppearance: () => void;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function applyWithActiveChrome(settings: AppearanceSettings): void {
  applyAppearanceToDom(settings, getActiveChromeSpec().defaultRadiusPx);
}

onChromeStyleRadiusChange((styleRadius) => {
  const settings = useThemeStore.getState().settings;
  applyAppearanceToDom(settings, styleRadius);
});

function schedulePersist(settings: AppearanceSettings): void {
  if (persistTimer) clearTimeout(persistTimer);
  useThemeStore.setState({ saveStatus: 'saving', lastError: null });
  persistTimer = setTimeout(async () => {
    const res = await getServices().storage.set(STORAGE_KEYS.APPEARANCE, settings);
    if (!res.ok) {
      useThemeStore.setState({ saveStatus: 'error', lastError: res.error.message });
      pushToast({
        title: 'Failed to save theme settings',
        description: res.error.message,
        tone: 'danger',
      });
      return;
    }
    useThemeStore.setState({ saveStatus: 'saved', lastError: null });
  }, 300);
}

function updateAndApply(updater: (prev: AppearanceSettings) => AppearanceSettings): void {
  const next = updater(useThemeStore.getState().settings);
  applyWithActiveChrome(next);
  useThemeStore.setState({ settings: next });
  eventBus.emit('theme.changed', { themeId: next.themeId, accentId: next.accentId });
  schedulePersist(next);
}

export const useThemeStore = create<ThemeStore>((set) => ({
  settings: DEFAULT_APPEARANCE,
  loaded: false,
  saveStatus: 'idle',
  lastError: null,
  hydrate: async () => {
    const res = await getServices().storage.get<unknown>(STORAGE_KEYS.APPEARANCE);
    if (!res.ok) {
      applyWithActiveChrome(DEFAULT_APPEARANCE);
      set({ settings: DEFAULT_APPEARANCE, loaded: true, lastError: res.error.message });
      pushToast({
        title: 'Using default appearance',
        description: res.error.message,
        tone: 'warn',
      });
      return;
    }

    if (res.value === null) {
      applyWithActiveChrome(DEFAULT_APPEARANCE);
      set({ settings: DEFAULT_APPEARANCE, loaded: true });
      return;
    }

    const parsed = AppearanceSettingsSchema.safeParse(res.value);
    if (!parsed.success) {
      applyWithActiveChrome(DEFAULT_APPEARANCE);
      set({ settings: DEFAULT_APPEARANCE, loaded: true });
      pushToast({
        title: 'Saved theme data was invalid',
        description: 'Restored default Cream appearance safely.',
        tone: 'warn',
      });
      return;
    }

    applyWithActiveChrome(parsed.data);
    set({ settings: parsed.data, loaded: true });
  },
  setThemeId: (themeId) => updateAndApply((prev) => ({ ...prev, themeId, customTheme: null })),
  setAccentId: (accentId) => updateAndApply((prev) => ({ ...prev, accentId })),
  setGlass: (glass) => updateAndApply((prev) => ({ ...prev, glass })),
  setReduceTransparency: (reduceTransparency) =>
    updateAndApply((prev) => ({ ...prev, reduceTransparency })),
  setRadiusPx: (radiusPx) => {
    const clamped = Math.min(24, Math.max(8, Math.round(radiusPx)));
    updateAndApply((prev) => ({
      ...prev,
      radiusPx: clamped,
      radiusOverridePx: clamped,
    }));
  },
  clearRadiusOverride: () =>
    updateAndApply((prev) => ({
      ...prev,
      radiusOverridePx: null,
    })),
  setDensity: (density) =>
    updateAndApply((prev) => ({
      ...prev,
      density: Math.min(1.25, Math.max(0.85, Number(density.toFixed(2)))),
    })),
  setAnimation: (animation) => updateAndApply((prev) => ({ ...prev, animation })),
  setHomeLayer: (homeLayer) => updateAndApply((prev) => ({ ...prev, homeLayer })),
  setHomeMouse: (homeMouse) => updateAndApply((prev) => ({ ...prev, homeMouse })),
  setHomeDensity: (homeDensity) => updateAndApply((prev) => ({ ...prev, homeDensity })),
  setHomeIdleMotion: (homeIdleMotion) => updateAndApply((prev) => ({ ...prev, homeIdleMotion })),
  setHomeIntro: (homeIntro) => updateAndApply((prev) => ({ ...prev, homeIntro })),
  markHomeIntroPlayed: (homeLastIntroDate) =>
    updateAndApply((prev) => ({ ...prev, homeLastIntroDate })),
  setDisplayName: (displayName) =>
    updateAndApply((prev) => ({
      ...prev,
      displayName: displayName.slice(0, 48),
    })),
  importCustomTheme: (customTheme) =>
    updateAndApply((prev) => ({
      ...prev,
      themeId: customTheme.id,
      customTheme,
    })),
  clearCustomTheme: () => updateAndApply((prev) => ({ ...prev, customTheme: null })),
  restoreAppearanceFromBackup: (raw) => {
    const parsed = AppearanceSettingsSchema.safeParse(raw);
    if (!parsed.success) return false;
    updateAndApply(() => parsed.data);
    return true;
  },
  resetAppearance: () => updateAndApply(() => DEFAULT_APPEARANCE),
}));
