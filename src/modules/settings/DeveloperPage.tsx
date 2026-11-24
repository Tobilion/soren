import React from 'react';
import { searchIndex } from '@/core/search/searchIndex';
import { getServices } from '@/services';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type {
  CommandFaultMode,
  NetworkPulseFaultMode,
  StorageFaultMode,
} from '@/services/mockControls/mockControls.types';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { useHomeTelemetryStore } from '@/shell/Home/homeTelemetryStore';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Badge, Button, pushToast, Segmented, Slider, Toggle } from '@/ui/primitives';
import { DailyAppMockSection } from './DailyAppMockSection';
import { NetworkConsoleMockSection } from './NetworkConsoleMockSection';

export function DeveloperPage(): React.ReactElement {
  const slowStorageMs = useMockControlsStore((s) => s.slowStorageMs);
  const failNextSave = useMockControlsStore((s) => s.failNextSave);
  const corruptLayoutOnNextLoad = useMockControlsStore((s) => s.corruptLayoutOnNextLoad);
  const storageFaultMode = useMockControlsStore((s) => s.storageFaultMode);
  const networkPulseMode = useMockControlsStore((s) => s.networkPulseMode);
  const slowSearchMs = useMockControlsStore((s) => s.slowSearchMs);
  const failSearchProviderId = useMockControlsStore((s) => s.failSearchProviderId);
  const throttleCpu = useMockControlsStore((s) => s.throttleCpu);
  const commandFaultMode = useMockControlsStore((s) => s.commandFaultMode);

  const setSlowStorageMs = useMockControlsStore((s) => s.setSlowStorageMs);
  const setFailNextSave = useMockControlsStore((s) => s.setFailNextSave);
  const setCorruptLayoutOnNextLoad = useMockControlsStore((s) => s.setCorruptLayoutOnNextLoad);
  const setStorageFaultMode = useMockControlsStore((s) => s.setStorageFaultMode);
  const setNetworkPulseMode = useMockControlsStore((s) => s.setNetworkPulseMode);
  const setSlowSearchMs = useMockControlsStore((s) => s.setSlowSearchMs);
  const setFailSearchProviderId = useMockControlsStore((s) => s.setFailSearchProviderId);
  const setThrottleCpu = useMockControlsStore((s) => s.setThrottleCpu);
  const setCommandFaultMode = useMockControlsStore((s) => s.setCommandFaultMode);
  const resetMocks = useMockControlsStore((s) => s.resetAll);

  const hydrateLayout = useLayoutStore((s) => s.hydrate);
  const resetLayout = useLayoutStore((s) => s.resetLayout);
  const resetAppearance = useThemeStore((s) => s.resetAppearance);

  const particleCount = useHomeTelemetryStore((s) => s.particleCount);
  const fps = useHomeTelemetryStore((s) => s.fps);
  const governorLevel = useHomeTelemetryStore((s) => s.governorLevel);
  const loopMode = useHomeTelemetryStore((s) => s.loopMode);
  const autoReduced = useHomeTelemetryStore((s) => s.autoReduced);
  const chromePref = useWindowSettingsStore((s) => s.settings.style);
  const resolvedChrome = useWindowSettingsStore((s) => s.resolvedStyle);
  const platformOS = getServices().platform.getOS();

  const [searchBench, setSearchBench] = React.useState<{
    elapsedMs: number;
    totalDocs: number;
    hits: number;
  } | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
          Developer & Mock Controls
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Inject latency, failures, and malformed payloads to test resilience before Stage B swap.
        </p>
      </div>

      {/* Home Particle Telemetry & CPU Throttle */}
      <div
        data-testid="dev-home-telemetry"
        className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-semibold text-[var(--heading)]">Home Canvas Telemetry</h3>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge tone="neutral" data-testid="dev-particle-count">
              {particleCount} particles
            </Badge>
            <Badge tone="neutral" data-testid="dev-fps">
              {fps} fps
            </Badge>
            <Badge tone={autoReduced ? 'warn' : 'ok'} data-testid="dev-governor-level">
              Governor: {governorLevel} ({loopMode})
            </Badge>
            <Badge tone="neutral" data-testid="dev-chrome-style">
              Style: {chromePref} -&gt; {resolvedChrome} ({platformOS})
            </Badge>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Throttle CPU</p>
            <p className="text-xs text-[var(--text-muted)]">
              Simulates &gt;24 ms frames to trigger the Home performance governor step-down.
            </p>
          </div>
          <Toggle
            checked={throttleCpu}
            onCheckedChange={setThrottleCpu}
            ariaLabel="Throttle CPU"
            data-testid="dev-throttle-cpu"
          />
        </div>
      </div>

      {/* Storage & Network Fault Controls */}
      <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text)]">Slow storage delay</span>
            <span className="tabular-nums text-[var(--text-muted)]">{slowStorageMs} ms</span>
          </div>
          <Slider
            ariaLabel="Slow storage delay milliseconds"
            min={0}
            max={3000}
            step={250}
            value={slowStorageMs}
            onValueChange={setSlowStorageMs}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Fail next save</p>
            <p className="text-xs text-[var(--text-muted)]">
              Causes the next storage write to return an error Result.
            </p>
          </div>
          <Toggle checked={failNextSave} onCheckedChange={setFailNextSave} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Corrupt layout on next load</p>
            <p className="text-xs text-[var(--text-muted)]">
              Returns malformed layout data to test Zod recovery fallback.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              setCorruptLayoutOnNextLoad(true);
              await hydrateLayout();
            }}
          >
            {corruptLayoutOnNextLoad ? 'Armed…' : 'Simulate corrupt load'}
          </Button>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] block">
            Storage fault mode
          </span>
          <Segmented<StorageFaultMode>
            ariaLabel="Storage fault mode"
            value={storageFaultMode}
            onValueChange={setStorageFaultMode}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'empty', label: 'Empty' },
              { value: 'partial', label: 'Partial' },
              { value: 'timeout', label: 'Timeout' },
              { value: 'denied', label: 'Denied' },
              { value: 'malformed', label: 'Malformed' },
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] block">
            Network pulse mode
          </span>
          <Segmented<NetworkPulseFaultMode>
            ariaLabel="Network pulse mode"
            value={networkPulseMode}
            onValueChange={setNetworkPulseMode}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'slow', label: 'Slow' },
              { value: 'offline', label: 'Offline' },
              { value: 'denied', label: 'Denied' },
            ]}
          />
        </div>
      </div>

      {/* Daily Apps & Clock Controls (Phase 3 & 4) */}
      <DailyAppMockSection />

      {/* Network & Console Fault Controls (Phase 5) */}
      <NetworkConsoleMockSection />

      {/* Search & Command Fault Controls */}
      <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-semibold text-[var(--heading)]">Search & Command Controls</h3>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await searchIndex.rebuild();
              const res = await searchIndex.query('study', { limitPerGroup: 5 });
              setSearchBench({
                elapsedMs: res.elapsedMs,
                totalDocs: res.totalDocs,
                hits: res.hits.length,
              });
            }}
          >
            Benchmark Search Index
          </Button>
        </div>

        {searchBench && (
          <p className="text-xs text-[var(--text-muted)]" data-testid="dev-search-bench">
            Indexed {searchBench.totalDocs} docs · query &ldquo;study&rdquo; returned{' '}
            {searchBench.hits} hits in {searchBench.elapsedMs} ms
          </p>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text)]">Slow search delay</span>
            <span className="tabular-nums text-[var(--text-muted)]">{slowSearchMs} ms</span>
          </div>
          <Slider
            ariaLabel="Slow search delay milliseconds"
            min={0}
            max={1500}
            step={150}
            value={slowSearchMs}
            onValueChange={setSlowSearchMs}
          />
        </div>

        <div className="space-y-1.5">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Index failure for provider</p>
            <p className="text-xs text-[var(--text-muted)]">
              Throws during indexing for the chosen provider so Command Palette shows partial/error
              state cleanly.
            </p>
          </div>
          <Segmented<string>
            ariaLabel="Fail search provider"
            value={failSearchProviderId ?? 'none'}
            onValueChange={(val) => {
              setFailSearchProviderId(val === 'none' ? null : val);
              void searchIndex.rebuild();
            }}
            options={[
              { value: 'none', label: 'None' },
              { value: 'notes-mock', label: 'Notes' },
              { value: 'flashcards-mock', label: 'Cards' },
              { value: 'reminders-mock', label: 'Reminders' },
              { value: 'all', label: 'All mock' },
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] block">
            Mock Command fault mode
          </span>
          <Segmented<CommandFaultMode>
            ariaLabel="Mock Command fault mode"
            value={commandFaultMode}
            onValueChange={setCommandFaultMode}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'slow', label: 'Slow' },
              { value: 'timeout', label: 'Timeout' },
              { value: 'denied', label: 'Denied' },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            resetMocks();
            pushToast({ title: 'Mock controls reset', tone: 'ok' });
          }}
        >
          Reset mock faults
        </Button>
        <Button size="sm" variant="secondary" onClick={resetLayout}>
          Reset window layout
        </Button>
        <Button size="sm" variant="secondary" onClick={resetAppearance}>
          Reset theme
        </Button>
        <a
          href="/gallery"
          className="inline-flex items-center min-h-8 px-3 py-1.5 text-xs font-medium rounded-[var(--btn-radius)] bg-[var(--accent)] text-[var(--accent-contrast)] hover:brightness-95"
        >
          Open UI Kit Gallery
        </a>
      </div>
    </div>
  );
}
