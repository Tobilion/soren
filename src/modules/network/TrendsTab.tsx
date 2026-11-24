import React from 'react';
import type {
  NetworkHistorySnapshot,
  NetworkRange,
  NetworkSettings,
} from '@/services/network/network.types';
import { Badge, EmptyState, Segmented } from '@/ui/primitives';
import { LatencySparkline } from './LatencySparkline';
import { UptimeHeatmap } from './UptimeHeatmap';

export interface TrendsTabProps {
  range: NetworkRange;
  onRangeChange: (range: NetworkRange) => void;
  history: NetworkHistorySnapshot | null;
  settings: NetworkSettings;
}

export function TrendsTab({
  range,
  onRangeChange,
  history,
  settings,
}: TrendsTabProps): React.ReactElement {
  if (!history || history.points.length === 0) {
    return (
      <EmptyState
        title="No trend samples yet"
        description="Run a speed test or enable normal probes in Developer settings to collect Lagos latency history."
      />
    );
  }

  const avgDown =
    history.points.reduce((sum, p) => sum + p.downMbps, 0) / history.points.length;
  const capPct = Math.min(
    100,
    Math.round((history.usedDataGb / Math.max(1, settings.monthlyDataCapGb)) * 100),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<NetworkRange>
          ariaLabel="Trends range"
          value={range}
          onValueChange={onRangeChange}
          options={[
            { value: '24h', label: '24h' },
            { value: '7d', label: '7d' },
            { value: '30d', label: '30d' },
          ]}
        />
        <div className="flex items-center gap-2">
          <Badge tone="neutral" data-testid="trends-p50">
            p50 {history.p50LatencyMs} ms
          </Badge>
          <Badge tone={history.p95LatencyMs > settings.latencyWarnMs ? 'warn' : 'accent'} data-testid="trends-p95">
            p95 {history.p95LatencyMs} ms
          </Badge>
          <Badge tone="ok">Avg {avgDown.toFixed(1)} Mbps</Badge>
        </div>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Latency trajectory ({range})</span>
          <span>{history.points.length} samples</span>
        </div>
        <LatencySparkline points={history.points} height={132} idSuffix={`trends-${range}`} />
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text)]">30-Day Uptime Heatmap</span>
          <span className="text-[var(--text-muted)]">
            {history.usedDataGb.toFixed(1)} / {settings.monthlyDataCapGb} GB used ({capPct}%)
          </span>
        </div>
        <UptimeHeatmap days={history.uptimeDays} />
      </div>
    </div>
  );
}
