import React from 'react';
import { AlertTriangle, HelpCircle, Play, WifiOff } from 'lucide-react';
import type { NetworkPulseSample } from '@/contract';
import { cn } from '@/lib/utils';
import type {
  NetworkHistorySnapshot,
  NetworkOutage,
  NetworkSettings,
  SpeedResult,
  SpeedTestProgress,
} from '@/services/network/network.types';
import { useThemeStore } from '@/shell/theme/themeStore';
import { DialGauge } from '@/ui/DialGauge';
import { effectiveAnimationLevel } from '@/ui/motion';
import { Badge, Button } from '@/ui/primitives';
import { LatencySparkline } from './LatencySparkline';
import { OutageTickBar, UptimeHeatmap } from './UptimeHeatmap';
import {
  computeHealthScore,
  computePlanProgressPct,
  evaluateSuitability,
  formatSpeedMbps,
} from './logic/units';

export interface MeasureTabProps {
  pulse: NetworkPulseSample | null;
  pulseError: string | null;
  lastTest: SpeedResult | null;
  history24h: NetworkHistorySnapshot | null;
  outages30d: NetworkOutage[];
  settings: NetworkSettings;
  testing: boolean;
  progress: SpeedTestProgress | null;
  onRunTest: () => void;
  onOpenTab: (tab: 'trends' | 'outages') => void;
}

export function MeasureTab({
  pulse,
  pulseError,
  lastTest,
  history24h,
  outages30d,
  settings,
  testing,
  progress,
  onRunTest,
  onOpenTab,
}: MeasureTabProps): React.ReactElement {
  const animSetting = useThemeStore((s) => s.settings.animation);
  const animationLevel = effectiveAnimationLevel(animSetting);
  const [showHealthDetail, setShowHealthDetail] = React.useState(false);

  const isOffline = Boolean(pulseError && !pulse);
  const activeDownMbps =
    testing && progress && progress.phase === 'download'
      ? progress.currentMbps
      : lastTest?.downMbps ?? pulse?.downMbps ?? null;
  const activeUpMbps =
    lastTest?.status === 'failed'
      ? null
      : lastTest?.status === 'partial'
        ? null
        : lastTest?.upMbps ?? (pulse ? Number((pulse.downMbps * 0.28).toFixed(1)) : null);
  const activeLatency = pulse?.latencyMs ?? lastTest?.latencyMs ?? null;
  const latestPoint = history24h?.points[history24h.points.length - 1];
  const activeLoss =
    isOffline
      ? 100
      : lastTest?.lossPct ?? latestPoint?.lossPct ?? (pulse?.status === 'degraded' ? 3.2 : 0.2);

  const formattedDown =
    activeDownMbps !== null && !isOffline
      ? formatSpeedMbps(activeDownMbps)
      : { value: '--', unit: 'Mbps', formatted: '-- Mbps' };
  const formattedUp =
    activeUpMbps !== null && !isOffline
      ? formatSpeedMbps(activeUpMbps)
      : { value: lastTest?.failedPhase === 'upload' ? 'Failed' : '--', unit: lastTest?.failedPhase === 'upload' ? '' : 'Mbps', formatted: '--' };

  const health = computeHealthScore({
    downMbps: isOffline ? null : activeDownMbps,
    upMbps: isOffline ? null : activeUpMbps,
    latencyMs: isOffline ? null : activeLatency,
    lossPct: activeLoss,
    offline: isOffline,
  });

  const suitability = evaluateSuitability({
    downMbps: isOffline ? null : activeDownMbps,
    latencyMs: isOffline ? null : activeLatency,
    lossPct: activeLoss,
    offline: isOffline,
  });

  const planPct = computePlanProgressPct(
    isOffline ? null : activeDownMbps,
    settings.planDownMbps,
  );

  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - health.score / 100);

  return (
    <div className="space-y-4">
      {isOffline && (
        <div
          data-testid="network-outage-banner"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--danger)] font-medium">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Connection outage active — probes unreachable ({pulseError})</span>
          </div>
          <Badge tone="danger">Outage</Badge>
        </div>
      )}

      {!isOffline && lastTest?.status === 'partial' && (
        <div
          data-testid="network-partial-banner"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--warn)] bg-[var(--warn-soft)] px-3.5 py-2 text-xs text-[var(--text)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0" />
            <span>
              <strong>Partial speed test:</strong> Download succeeded ({lastTest.downMbps} Mbps),
              but upload failed ({lastTest.errorMessage}).
            </span>
          </div>
          <Badge tone="warn">Partial</Badge>
        </div>
      )}

      {!isOffline && lastTest?.status === 'failed' && (
        <div
          data-testid="network-failed-test-banner"
          className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--text)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
            <span>
              <strong>Speed test failed:</strong> {lastTest.errorMessage}
            </span>
          </div>
          <Badge tone="danger">Test failed</Badge>
        </div>
      )}

      {/* Main 2-column Measure layout matching 03-Network-App */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_210px] gap-4">
        <div className="space-y-4">
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 relative">
            <DialGauge
              value={isOffline ? 0 : activeDownMbps}
              max={Math.max(100, settings.planDownMbps)}
              displayValue={formattedDown.value}
              unit={formattedDown.unit}
              label={testing && progress ? `Testing (${progress.phase})…` : 'Download'}
              statusText={health.statusLabel}
              statusTone={
                isOffline
                  ? 'danger'
                  : health.statusLabel === 'Optimal'
                    ? 'ok'
                    : health.statusLabel === 'Fair'
                      ? 'warn'
                      : 'danger'
              }
              animationLevel={animationLevel}
            />

            <div className="mt-1 flex items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={testing}
                data-testid="run-speed-test-btn"
                onClick={onRunTest}
              >
                <Play className="w-3.5 h-3.5" />
                {testing ? `Running (${progress?.percent ?? 0}%)…` : 'Run speed test'}
              </Button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]" data-testid="metered-connection-note">
              Speed tests use real network data. On a metered connection this may cost money;
              Ookla runs only after your stored consent, otherwise the NetPulse
              fallback measures real throughput via its own engine (no host is configured here).
              To enable Ookla: <code>winget install Ookla.Speedtest.CLI</code> (user scope, no admin).
            </p>
          </div>

          {/* 3 Metric Tiles: Upload, Latency, Loss */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-center">
              <span className="text-xs text-[var(--text-muted)] block">Upload</span>
              <p className="font-serif-display text-xl font-semibold tabular-nums text-[var(--heading)] mt-1">
                {formattedUp.value}{' '}
                {formattedUp.unit && (
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    {formattedUp.unit}
                  </span>
                )}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-center">
              <span className="text-xs text-[var(--text-muted)] block">Latency</span>
              <p className="font-serif-display text-xl font-semibold tabular-nums text-[var(--heading)] mt-1">
                {activeLatency !== null && !isOffline ? activeLatency : '--'}{' '}
                <span className="text-xs font-normal text-[var(--text-muted)]">ms</span>
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-center">
              <span className="text-xs text-[var(--text-muted)] block">Loss</span>
              <p className="font-serif-display text-xl font-semibold tabular-nums text-[var(--heading)] mt-1">
                {activeLoss.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>

        {/* Right rail: Health ring + Plan Progress + Categories */}
        <aside className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2 relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text)]">Health</span>
              <button
                type="button"
                aria-expanded={showHealthDetail}
                aria-label="Toggle health score breakdown"
                data-testid="health-breakdown-btn"
                onClick={() => setShowHealthDetail((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Why
              </button>
            </div>

            <div className="flex justify-center py-1">
              <svg width="96" height="96" viewBox="0 0 96 96" aria-label={`Health score ${health.score}`}>
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke={
                    health.score >= 80
                      ? 'var(--accent)'
                      : health.score >= 55
                        ? 'var(--warn)'
                        : 'var(--danger)'
                  }
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 48 48)"
                />
                <text
                  x="48"
                  y="54"
                  textAnchor="middle"
                  className="font-serif-display text-2xl font-semibold fill-[var(--heading)]"
                >
                  {health.score}
                </text>
              </svg>
            </div>

            {showHealthDetail && (
              <div
                data-testid="health-breakdown-popover"
                className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] p-2.5 space-y-1.5 text-xs shadow-[var(--shadow-md)]"
              >
                {health.factors.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">{f.label}</span>
                    <span className="tabular-nums font-medium text-[var(--text)]">
                      {f.points}/{f.maxPoints}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text)] block">Plan Progress</span>
            <p className="text-xs tabular-nums text-[var(--text-muted)]">
              {planPct}% of {settings.planDownMbps} Mbps plan
            </p>
            <div className="h-2 rounded-full bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
              <div
                className="h-full bg-[var(--accent)] rounded-full transition-transform duration-[var(--dur-base)]"
                style={{ width: `${planPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text)] block">Categories</span>
            {suitability.map((cat) => (
              <div key={cat.id} className="space-y-0.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text)]">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full',
                        cat.tier === 'ok'
                          ? 'bg-[var(--ok)]'
                          : cat.tier === 'warn'
                            ? 'bg-[var(--warn)]'
                            : 'bg-[var(--danger)]',
                      )}
                    />
                    {cat.label}
                  </span>
                  <span className="text-[var(--text-muted)]">{cat.verdict}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] pl-3.5">{cat.rule}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* Bottom Summary Strip matching 03-Network-App */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/35 p-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text)]">Latency Sparkline</span>
            <button
              type="button"
              onClick={() => onOpenTab('trends')}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Trends →
            </button>
          </div>
          <LatencySparkline points={history24h?.points ?? []} height={68} idSuffix="preview" />
          <span className="text-[11px] text-[var(--text-muted)] block">Latency (24h)</span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text)]">Uptime Heatmap</span>
            <button
              type="button"
              onClick={() => onOpenTab('outages')}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Outages ({outages30d.length}) →
            </button>
          </div>
          <UptimeHeatmap days={history24h?.uptimeDays ?? []} compact />
          <div className="pt-1">
            <span className="text-[11px] text-[var(--text-muted)] block mb-1">Outages (30d)</span>
            <OutageTickBar outages={outages30d} rangeDays={30} />
          </div>
        </div>
      </div>
    </div>
  );
}
