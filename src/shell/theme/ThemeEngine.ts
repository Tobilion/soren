import type { AppearanceSettings, ThemeFile } from '@/contract';
import { effectiveAnimationLevel } from '@/ui/motion';
import { THEME_PRESETS, resolveAccentPair } from './presets';

export function resolveEffectiveRadiusPx(
  settings: Pick<AppearanceSettings, 'radiusPx' | 'radiusOverridePx'>,
  styleDefaultRadiusPx?: number,
): number {
  return settings.radiusOverridePx ?? styleDefaultRadiusPx ?? settings.radiusPx ?? 16;
}

export function applyAppearanceToDom(
  settings: AppearanceSettings,
  styleDefaultRadiusPx?: number,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const effectiveGlass = settings.reduceTransparency ? 'off' : settings.glass;
  const effectiveAnim = effectiveAnimationLevel(settings.animation);
  const resolvedRadius = resolveEffectiveRadiusPx(settings, styleDefaultRadiusPx);

  root.setAttribute('data-theme', settings.themeId);
  root.setAttribute('data-accent', settings.accentId);
  root.setAttribute('data-glass', effectiveGlass);
  root.setAttribute('data-animation', effectiveAnim);
  root.style.setProperty('--win-radius', `${resolvedRadius}px`);
  root.style.setProperty('--btn-radius', `${Math.max(6, Math.round(resolvedRadius * 0.625))}px`);
  root.style.setProperty('--density', String(settings.density));

  if (settings.customTheme) {
    applyThemeTokensInline(settings.customTheme, settings);
  } else {
    clearCustomThemeTokensInline();
  }
}

export function applyThemeTokensInline(theme: ThemeFile, settings: AppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--bg', theme.tokens.bg);
  root.style.setProperty('--surface', theme.tokens.surface);
  root.style.setProperty('--surface-2', theme.tokens.surface2);
  root.style.setProperty('--border', theme.tokens.border);
  root.style.setProperty('--text', theme.tokens.text);
  root.style.setProperty('--text-muted', theme.tokens.textMuted);
  root.style.setProperty('--heading', theme.tokens.heading);
  root.style.setProperty('--ok', theme.tokens.ok);
  root.style.setProperty('--warn', theme.tokens.warn);
  root.style.setProperty('--danger', theme.tokens.danger);

  const pair = resolveAccentPair(settings.themeId, settings.accentId, theme.look);
  root.style.setProperty('--accent', pair.accent);
  root.style.setProperty('--accent-contrast', pair.contrast);
}

export function clearCustomThemeTokensInline(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const props = [
    '--bg',
    '--surface',
    '--surface-2',
    '--border',
    '--text',
    '--text-muted',
    '--heading',
    '--ok',
    '--warn',
    '--danger',
    '--accent',
    '--accent-contrast',
  ];
  for (const prop of props) {
    root.style.removeProperty(prop);
  }
}

export function getActiveThemeFile(settings: AppearanceSettings): ThemeFile {
  return settings.customTheme ?? THEME_PRESETS[settings.themeId];
}
