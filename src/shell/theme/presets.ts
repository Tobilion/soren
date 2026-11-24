import type { AccentId, AppearanceSettings, ThemeFile, ThemeId } from '@/contract';
import themesData from '@/ui/themes.json';

export interface AccentPreset {
  id: AccentId;
  name: string;
  swatchHex: string;
  light: { accent: string; contrast: string };
  dark: { accent: string; contrast: string };
}

export const THEME_PRESETS = themesData.themes as Record<ThemeId, ThemeFile>;
export const ACCENT_PRESETS = themesData.accents as Record<AccentId, AccentPreset>;

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  version: 1,
  themeId: 'cream',
  accentId: 'ember',
  glass: 'frosted',
  reduceTransparency: false,
  radiusPx: 16,
  radiusOverridePx: null,
  density: 1,
  animation: 'full',
  customTheme: null,
  homeLayer: 'particles',
  homeMouse: 'scatter',
  homeDensity: 'medium',
  homeIdleMotion: true,
  homeIntro: 'daily',
  homeLastIntroDate: null,
  displayName: 'there',
};

export function resolveAccentPair(
  themeId: ThemeId,
  accentId: AccentId,
  lookOverride?: 'light' | 'dark',
): { accent: string; contrast: string } {
  const look = lookOverride ?? THEME_PRESETS[themeId].look;
  const preset = ACCENT_PRESETS[accentId];
  return look === 'light' ? preset.light : preset.dark;
}
