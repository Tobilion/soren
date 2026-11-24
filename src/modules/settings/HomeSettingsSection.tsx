import React from 'react';
import type { HomeDensity, HomeIntroFreq, HomeLayerMode, HomeMouseMode } from '@/contract';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { useHomeTelemetryStore } from '@/shell/Home/homeTelemetryStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Button, pushToast, Segmented, Toggle } from '@/ui/primitives';

export function HomeSettingsSection(): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);
  const setHomeLayer = useThemeStore((s) => s.setHomeLayer);
  const setHomeMouse = useThemeStore((s) => s.setHomeMouse);
  const setHomeDensity = useThemeStore((s) => s.setHomeDensity);
  const setHomeIdleMotion = useThemeStore((s) => s.setHomeIdleMotion);
  const setHomeIntro = useThemeStore((s) => s.setHomeIntro);
  const setDisplayName = useThemeStore((s) => s.setDisplayName);
  const autoReduced = useHomeTelemetryStore((s) => s.autoReduced);

  const handleClearHistory = async () => {
    await getServices().storage.remove(STORAGE_KEYS.ASK_HISTORY);
    pushToast({ title: 'Cleared Ask history', tone: 'ok', source: 'settings' });
  };

  return (
    <div
      className="pt-4 mt-2 border-t border-[var(--border)] space-y-3"
      data-testid="home-settings-section"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif-display text-lg font-semibold text-[var(--heading)]">Home</h3>
        {autoReduced && (
          <Badge tone="warn" data-testid="home-auto-reduced-badge">
            Auto-reduced
          </Badge>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Home layer</span>
        <Segmented<HomeLayerMode>
          ariaLabel="Home layer"
          value={settings.homeLayer}
          onValueChange={setHomeLayer}
          options={[
            { value: 'particles', label: 'Particles' },
            { value: 'static', label: 'Static' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Mouse effect</span>
        <Segmented<HomeMouseMode>
          ariaLabel="Mouse effect"
          value={settings.homeMouse}
          onValueChange={setHomeMouse}
          options={[
            { value: 'scatter', label: 'Scatter' },
            { value: 'follow', label: 'Follow' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Density</span>
        <Segmented<HomeDensity>
          ariaLabel="Particle density"
          value={settings.homeDensity}
          onValueChange={(d) => {
            useHomeTelemetryStore
              .getState()
              .setParticleMetrics({ governorLevel: d, autoReduced: false });
            setHomeDensity(d);
          }}
          options={[
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--text-muted)]">Idle motion</span>
        <Toggle checked={settings.homeIdleMotion} onCheckedChange={setHomeIdleMotion} label="" />
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <span className="text-xs font-medium text-[var(--text-muted)]">Intro frequency</span>
        <Segmented<HomeIntroFreq>
          ariaLabel="Home intro frequency"
          value={settings.homeIntro}
          onValueChange={setHomeIntro}
          options={[
            { value: 'always', label: 'Always' },
            { value: 'daily', label: 'Once per day' },
            { value: 'never', label: 'Never' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label
          htmlFor="soren-display-name"
          className="text-xs font-medium text-[var(--text-muted)]"
        >
          Display name
        </label>
        <input
          id="soren-display-name"
          type="text"
          value={settings.displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="there"
          className="h-8 w-44 px-2.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] focus:outline-2 focus:outline-[var(--accent)]"
        />
      </div>

      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={handleClearHistory}>
          Clear Ask history
        </Button>
      </div>
    </div>
  );
}
