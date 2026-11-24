import React from 'react';
import { Check, Download, Upload } from 'lucide-react';
import {
  ThemeFileSchema,
  type AccentId,
  type AnimationLevel,
  type GlassTier,
  type ThemeId,
} from '@/contract';
import { cn } from '@/lib/utils';
import { CHROME_STYLES } from '@/shell/chrome/chromeStyles';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { wcagRatio } from '@/shell/theme/contrast';
import { ACCENT_PRESETS, resolveAccentPair, THEME_PRESETS } from '@/shell/theme/presets';
import { getActiveThemeFile } from '@/shell/theme/ThemeEngine';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Button, pushToast, Segmented, Slider, Toggle } from '@/ui/primitives';
import { HomeSettingsSection } from './HomeSettingsSection';

const THEME_IDS: ThemeId[] = ['cream', 'graphite', 'midnight'];
const ACCENT_IDS: AccentId[] = ['ember', 'lime', 'violet', 'rose', 'teal', 'gold'];

export function AppearancePreview(): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);
  const resolvedStyle = useWindowSettingsStore((s) => s.resolvedStyle);
  const effectiveRadius = settings.radiusOverridePx ?? CHROME_STYLES[resolvedStyle].defaultRadiusPx;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-serif-display text-lg font-semibold text-[var(--heading)]">Preview</h2>
      <div
        data-theme={settings.themeId}
        data-accent={settings.accentId}
        data-glass={settings.reduceTransparency ? 'off' : settings.glass}
        className="relative h-[220px] rounded-[var(--win-radius)] border border-[var(--border)] bg-[var(--bg)] p-3 overflow-hidden flex flex-col justify-between shadow-[var(--shadow-sm)]"
      >
        {/* Mini TopBar */}
        <div className="flex items-center justify-between px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--topbar-bg)] border border-[var(--border)] text-[10px]">
          <span className="font-semibold text-[var(--text)]">Soren</span>
          <span className="tabular-nums text-[var(--text-muted)]">10:30 AM</span>
        </div>

        {/* Mini Windows */}
        <div className="relative flex-1 my-2">
          <div
            style={{ borderRadius: `${Math.max(5, Math.round(effectiveRadius * 0.55))}px` }}
            className="absolute left-1 top-3 w-28 h-24 bg-[var(--surface)] border border-[var(--border)] p-2 shadow-[var(--shadow-sm)] space-y-1.5"
          >
            <div className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-close)]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-min)]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-max)]" />
            </div>
            <div className="h-1.5 w-14 rounded bg-[var(--heading)] opacity-70" />
            <div className="h-2 w-full rounded bg-[var(--accent)]" />
            <div className="h-1.5 w-16 rounded bg-[var(--surface-2)]" />
          </div>

          <div
            style={{ borderRadius: `${Math.max(5, Math.round(effectiveRadius * 0.55))}px` }}
            className="absolute right-1 top-1 w-32 h-24 bg-[var(--surface)] border border-[var(--border)] p-2 shadow-[var(--shadow-md)] space-y-1.5"
          >
            <div className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-close)]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-min)]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--win-max)]" />
            </div>
            <div className="h-2 w-16 rounded bg-[var(--text)] opacity-80" />
            <div className="h-1.5 w-24 rounded bg-[var(--text-muted)] opacity-45" />
            <div className="h-1.5 w-20 rounded bg-[var(--text-muted)] opacity-45" />
          </div>
        </div>

        {/* Mini Dock */}
        <div className="mx-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--dock-bg)] border border-[var(--border)] shadow-[var(--shadow-sm)]">
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={cn(
                'w-3 h-3 rounded-[4px]',
                idx === 1 ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)]',
              )}
            />
          ))}
        </div>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Live miniature desk rendered from active tokens.
      </p>
    </div>
  );
}

export function AppearancePage(): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);
  const saveStatus = useThemeStore((s) => s.saveStatus);
  const setThemeId = useThemeStore((s) => s.setThemeId);
  const setAccentId = useThemeStore((s) => s.setAccentId);
  const setGlass = useThemeStore((s) => s.setGlass);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);
  const setRadiusPx = useThemeStore((s) => s.setRadiusPx);
  const clearRadiusOverride = useThemeStore((s) => s.clearRadiusOverride);
  const setDensity = useThemeStore((s) => s.setDensity);
  const setAnimation = useThemeStore((s) => s.setAnimation);
  const importCustomTheme = useThemeStore((s) => s.importCustomTheme);
  const resolvedStyle = useWindowSettingsStore((s) => s.resolvedStyle);
  const effectiveRadiusPx =
    settings.radiusOverridePx ?? CHROME_STYLES[resolvedStyle].defaultRadiusPx;

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const activeTheme = getActiveThemeFile(settings);
  const accentPair = resolveAccentPair(settings.themeId, settings.accentId, activeTheme.look);

  const bodyContrast = wcagRatio(activeTheme.tokens.text, activeTheme.tokens.surface);
  const accentOnSurface = wcagRatio(accentPair.accent, activeTheme.tokens.surface);
  const contrastOnAccent = wcagRatio(accentPair.contrast, accentPair.accent);
  const minContrast = Math.min(bodyContrast, accentOnSurface, contrastOnAccent);
  const passesAllAA = minContrast >= 4.5;

  const handleExportTheme = () => {
    const json = JSON.stringify(activeTheme, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soren-theme-${activeTheme.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      title: 'Theme exported',
      description: `${activeTheme.name} JSON downloaded.`,
      tone: 'ok',
    });
  };

  const handleImportTheme = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = ThemeFileSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        pushToast({
          title: 'Invalid theme file',
          description: 'JSON did not match ThemeFile schema.',
          tone: 'danger',
        });
        return;
      }
      importCustomTheme(parsed.data);
      pushToast({ title: 'Theme imported', description: parsed.data.name, tone: 'ok' });
    } catch {
      pushToast({
        title: 'Import failed',
        description: 'Could not read theme JSON file.',
        tone: 'danger',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
          Appearance
        </h2>
        {saveStatus === 'saving' && (
          <span className="text-xs text-[var(--text-muted)]">Saving…</span>
        )}
      </div>

      {/* Theme cards */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-[var(--text-muted)] block">Theme</span>
        <div className="grid grid-cols-3 gap-2.5">
          {THEME_IDS.map((id) => {
            const preset = THEME_PRESETS[id];
            const active = settings.themeId === id && !settings.customTheme;
            return (
              <button
                key={id}
                type="button"
                data-theme-card={id}
                aria-pressed={active}
                onClick={() => setThemeId(id)}
                className={cn(
                  'flex flex-col items-center gap-1.5 p-2 rounded-[var(--radius-md)] border cursor-pointer transition-colors',
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]',
                )}
              >
                <div
                  data-theme={id}
                  className="w-full h-11 rounded-[var(--radius-sm)] border border-[var(--border)] overflow-hidden grid grid-cols-2"
                >
                  <span className="bg-[var(--bg)]" />
                  <span className="bg-[var(--surface)]" />
                </div>
                <span className="text-xs font-medium text-[var(--text)]">{preset.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent swatches */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-[var(--text-muted)] block">Accent</span>
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_IDS.map((id) => {
            const active = settings.accentId === id;
            const preset = ACCENT_PRESETS[id];
            return (
              <button
                key={id}
                type="button"
                data-theme={settings.themeId}
                data-accent={id}
                aria-label={`Accent ${preset.name}`}
                aria-pressed={active}
                onClick={() => setAccentId(id)}
                className={cn(
                  'relative w-8 h-8 rounded-full border-2 cursor-pointer flex items-center justify-center transition-transform hover:scale-105',
                  'bg-[var(--accent-swatch)]',
                  active
                    ? 'border-[var(--text)] ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)]'
                    : 'border-[var(--border)]',
                )}
              >
                {active && (
                  <Check className="w-4 h-4 text-[var(--p-graphite-bg)]" strokeWidth={3} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Glass */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Glass</span>
        <Segmented<GlassTier>
          ariaLabel="Glass tier"
          value={settings.glass}
          onValueChange={setGlass}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'frosted', label: 'Frosted' },
            { value: 'liquid', label: 'Liquid' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--text-muted)]">Reduce transparency</span>
        <Toggle checked={settings.reduceTransparency} onCheckedChange={setReduceTransparency} />
      </div>

      {/* Radius slider */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--text-muted)]">Radius</span>
            {settings.radiusOverridePx !== null && (
              <button
                type="button"
                onClick={clearRadiusOverride}
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Reset to style ({CHROME_STYLES[resolvedStyle].defaultRadiusPx}px)
              </button>
            )}
          </div>
          <span className="tabular-nums text-[var(--text)]">{effectiveRadiusPx}px</span>
        </div>
        <Slider
          ariaLabel="Window corner radius"
          min={8}
          max={24}
          step={1}
          value={effectiveRadiusPx}
          onValueChange={setRadiusPx}
        />
      </div>

      {/* Density slider */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-muted)]">Density</span>
          <span className="tabular-nums text-[var(--text)]">{settings.density.toFixed(2)}×</span>
        </div>
        <Slider
          ariaLabel="Interface density"
          min={0.85}
          max={1.25}
          step={0.05}
          value={settings.density}
          onValueChange={setDensity}
        />
      </div>

      {/* Animation */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Animation</span>
        <Segmented<AnimationLevel>
          ariaLabel="Animation level"
          value={settings.animation}
          onValueChange={setAnimation}
          options={[
            { value: 'full', label: 'Full' },
            { value: 'reduced', label: 'Reduced' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </div>

      {/* Live WCAG contrast checker + JSON import/export */}
      <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <Badge tone={passesAllAA ? 'ok' : 'warn'}>
          Contrast AA {passesAllAA ? 'pass' : 'check'} · Body {bodyContrast}:1 · Accent{' '}
          {accentOnSurface}:1
        </Badge>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleExportTheme}>
            <Download className="w-3.5 h-3.5" />
            Export
          </Button>
          <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Import
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportTheme}
          />
        </div>
      </div>

      <HomeSettingsSection />
    </div>
  );
}
