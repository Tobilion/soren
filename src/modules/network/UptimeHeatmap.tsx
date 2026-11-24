import React from 'react';
import { nowMs } from '@/core/clock';
import { cn } from '@/lib/utils';
import type { NetworkOutage, NetworkUptimeDay } from '@/services/network/network.types';
import { formatDurationCompact } from './logic/units';

export interface UptimeHeatmapProps {
  days: NetworkUptimeDay[];
  compact?: boolean;
}

export function UptimeHeatmap({ days, compact = false }: UptimeHeatmapProps): React.ReactElement {
  if (days.length === 0) {
    return <p className="text-xs text-[var(--text-muted)]">No uptime data available.</p>;
  }

  return (
    <div
      data-testid="network-uptime-heatmap"
      className={cn('grid gap-1', compact ? 'grid-cols-15' : 'grid-cols-10 sm:grid-cols-15')}
    >
      {days.map((day) => {
        const toneClass =
          day.uptimePct >= 99.8
            ? 'bg-[var(--ok)]'
            : day.uptimePct >= 98
              ? 'bg-[var(--accent)] opacity-85'
              : day.uptimePct >= 95
                ? 'bg-[var(--warn)]'
                : 'bg-[var(--danger)]';

        return (
          <div
            key={day.dateKey}
            title={`${day.dateKey}: ${day.uptimePct}% uptime · ${day.outageCount} outage(s) · avg ${day.avgLatencyMs} ms`}
            className={cn(
              'rounded-[3px] transition-opacity',
              compact ? 'h-2.5' : 'h-4',
              toneClass,
            )}
          />
        );
      })}
    </div>
  );
}

export interface OutageTickBarProps {
  outages: NetworkOutage[];
  rangeDays?: number;
}

export function OutageTickBar({ outages, rangeDays = 30 }: OutageTickBarProps): React.ReactElement {
  const endMs = nowMs();
  const spanMs = rangeDays * 86_400_000;
  const startMs = endMs - spanMs;

  return (
    <div
      data-testid="network-outage-timeline"
      className="relative h-5 flex items-center"
      aria-label={`Outages over ${rangeDays} days`}
    >
      <div className="w-full h-px bg-[var(--border-strong)] relative">
        <span className="absolute left-0 -top-1 w-px h-2 bg-[var(--border-strong)]" />
        <span className="absolute right-0 -top-1 w-px h-2 bg-[var(--border-strong)]" />
        {outages.map((out) => {
          const clampedStart = Math.max(startMs, out.startMs);
          const pct = Math.max(2, Math.min(98, ((clampedStart - startMs) / spanMs) * 100));
          return (
            <span
              key={out.id}
              title={`Outage ${new Date(out.startMs).toLocaleString()} (${formatDurationCompact(out.durationMs)}, cause: ${out.cause})`}
              style={{ left: `${pct.toFixed(1)}%` }}
              className="absolute -top-1.5 -translate-x-1/2 w-1.5 h-3 rounded-full bg-[var(--danger)]"
            />
          );
        })}
      </div>
    </div>
  );
}
