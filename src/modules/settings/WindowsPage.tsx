import React from 'react';
import { Monitor, RotateCcw } from 'lucide-react';
import type { LaunchSizePreset, WindowChromeStyle } from '@/contract';
import { cn } from '@/lib/utils';
import { getServices } from '@/services';
import { CHROME_STYLES, resolveWindowChromeStyle } from '@/shell/chrome/chromeStyles';
import { WindowChrome } from '@/shell/chrome/WindowChrome';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Button, Dialog, pushToast, Segmented, Slider, Toggle } from '@/ui/primitives';

interface StyleCardOption {
  id: WindowChromeStyle;
  title: string;
  subtitle: string;
}

export function WindowsPage(): React.ReactElement {
  const settings = useWindowSettingsStore((s) => s.settings);
  const resolvedStyle = useWindowSettingsStore((s) => s.resolvedStyle);
  const saveStatus = useWindowSettingsStore((s) => s.saveStatus);
  const setStyle = useWindowSettingsStore((s) => s.setStyle);
  const setSnapEnabled = useWindowSettingsStore((s) => s.setSnapEnabled);
  const setSnapTolerancePx = useWindowSettingsStore((s) => s.setSnapTolerancePx);
  const setLaunchSize = useWindowSettingsStore((s) => s.setLaunchSize);
  const resetWindowSettings = useWindowSettingsStore((s) => s.resetWindowSettings);

  const radiusOverridePx = useThemeStore((s) => s.settings.radiusOverridePx);
  const clearRadiusOverride = useThemeStore((s) => s.clearRadiusOverride);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);

  const detectedOS = getServices().platform.getOS();
  const autoResolved = resolveWindowChromeStyle(
    'auto',
    () => detectedOS,
    () => true,
  );

  const options: StyleCardOption[] = [
    {
      id: 'auto',
      title: 'Match my system',
      subtitle: `Resolves to ${CHROME_STYLES[autoResolved].name} (${detectedOS})`,
    },
    {
      id: 'mac',
      title: 'Mac',
      subtitle: 'Left dots, centered title, 16px radius',
    },
    {
      id: 'windows',
      title: 'Windows',
      subtitle: 'Right caption bar, app icon, 8px radius',
    },
    {
      id: 'minimal',
      title: 'Minimal',
      subtitle: 'Rounded-square buttons, left title, 12px',
    },
  ];

  const handleConfirmReset = () => {
    resetWindowSettings();
    clearRadiusOverride();
    setConfirmResetOpen(false);
    pushToast({
      title: 'Window settings reset',
      description: 'Restored default Mac style, 24px snap tolerance, and Comfortable launch size.',
      tone: 'ok',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
            Windows
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Customize title-bar chrome, edge snapping, and default App launch dimensions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="neutral" data-testid="windows-resolved-badge">
            <Monitor className="w-3 h-3 mr-1 inline" />
            Active: {CHROME_STYLES[resolvedStyle].name}
          </Badge>
          {saveStatus === 'saving' && (
            <span className="text-xs text-[var(--text-muted)]">Saving…</span>
          )}
        </div>
      </div>

      {/* Window Style selector with live WindowChrome previews */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span id="window-style-label" className="text-xs font-medium text-[var(--text-muted)]">
            Window style
          </span>
          {radiusOverridePx !== null && (
            <button
              type="button"
              onClick={() => clearRadiusOverride()}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Use style corner radius ({CHROME_STYLES[resolvedStyle].defaultRadiusPx}px)
            </button>
          )}
        </div>

        <div
          role="radiogroup"
          aria-labelledby="window-style-label"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {options.map((opt) => {
            const active = settings.style === opt.id;
            const previewStyleId = opt.id === 'auto' ? autoResolved : opt.id;
            const previewRadius = CHROME_STYLES[previewStyleId].defaultRadiusPx;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-window-style-card={opt.id}
                onClick={() => setStyle(opt.id)}
                className={cn(
                  'text-left rounded-[var(--radius-md)] border p-3 transition-colors cursor-pointer space-y-2.5 focus-visible:outline-2 focus-visible:outline-[var(--focus)]',
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)]/70 hover:border-[var(--border-strong)]',
                )}
              >
                <div
                  style={{ borderRadius: `${previewRadius}px` }}
                  className="overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]"
                >
                  <WindowChrome
                    styleId={previewStyleId}
                    title="Notes"
                    icon="notes"
                    isFocused={true}
                    isFullscreen={false}
                    preview={true}
                  />
                  <div className="px-3 py-2 space-y-1">
                    <div className="h-1.5 w-20 rounded bg-[var(--heading)]/40" />
                    <div className="h-1.5 w-28 rounded bg-[var(--text-muted)]/30" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text)]">{opt.title}</p>
                    <p className="text-xs text-[var(--text-muted)] truncate">{opt.subtitle}</p>
                  </div>
                  <Badge tone={active ? 'accent' : 'neutral'}>
                    {CHROME_STYLES[previewStyleId].titleBarHeightPx}px
                  </Badge>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Snap behavior */}
      <section className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Edge snapping</p>
            <p className="text-xs text-[var(--text-muted)]">
              Snap windows to halves, thirds, or fullscreen when dragged near screen edges.
            </p>
          </div>
          <Toggle
            checked={settings.snapEnabled}
            onCheckedChange={setSnapEnabled}
            ariaLabel="Enable window edge snapping"
            data-testid="windows-snap-toggle"
          />
        </div>

        <div className={cn('space-y-1', !settings.snapEnabled && 'opacity-50 pointer-events-none')}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-muted)]">Snap edge tolerance</span>
            <span className="tabular-nums text-[var(--text)]" data-testid="windows-snap-value">
              {settings.snapTolerancePx} px
            </span>
          </div>
          <Slider
            ariaLabel="Window snap edge tolerance"
            min={8}
            max={64}
            step={2}
            value={settings.snapTolerancePx}
            onValueChange={setSnapTolerancePx}
          />
        </div>
      </section>

      {/* Default launch size */}
      <section className="flex items-center justify-between gap-3 flex-wrap rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <div>
          <p className="text-sm font-medium text-[var(--text)]">Default launch size</p>
          <p className="text-xs text-[var(--text-muted)]">
            Scales newly opened Apps (Compact 0.85×, Comfortable 1×, Large 1.2×) clamped to canvas.
          </p>
        </div>
        <Segmented<LaunchSizePreset>
          ariaLabel="Default launch size"
          value={settings.launchSize}
          onValueChange={setLaunchSize}
          options={[
            { value: 'compact', label: 'Compact' },
            { value: 'comfortable', label: 'Comfortable' },
            { value: 'large', label: 'Large' },
          ]}
        />
      </section>

      {/* Reset action */}
      <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-[var(--text-muted)]">
          Window chrome applies uniformly across all Apps and workspaces without moving outer
          frames.
        </p>
        <Button
          size="sm"
          variant="secondary"
          data-testid="windows-reset-btn"
          onClick={() => setConfirmResetOpen(true)}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset window settings
        </Button>
      </div>

      <Dialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset window settings?"
        description="Restores Mac window style, 24px edge snap tolerance, Comfortable launch size, and clears style corner radius override."
      >
        <p className="text-xs text-[var(--text-muted)]">
          Your open windows remain in place with only their title-bar chrome restored.
        </p>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirmResetOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            data-testid="windows-reset-confirm"
            onClick={handleConfirmReset}
          >
            Reset settings
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
