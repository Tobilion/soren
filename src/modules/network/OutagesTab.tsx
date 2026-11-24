import React from 'react';
import { format } from 'date-fns';
import { WifiOff } from 'lucide-react';
import type { NetworkOutage, NetworkRange } from '@/services/network/network.types';
import { Badge, EmptyState, Segmented } from '@/ui/primitives';
import { OutageTickBar } from './UptimeHeatmap';
import { formatDurationCompact } from './logic/units';

export interface OutagesTabProps {
  range: NetworkRange;
  onRangeChange: (range: NetworkRange) => void;
  outages: NetworkOutage[];
}

export function OutagesTab({
  range,
  onRangeChange,
  outages,
}: OutagesTabProps): React.ReactElement {
  const days = range === '24h' ? 1 : range === '7d' ? 7 : 30;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<NetworkRange>
          ariaLabel="Outages range"
          value={range}
          onValueChange={onRangeChange}
          options={[
            { value: '24h', label: '24h' },
            { value: '7d', label: '7d' },
            { value: '30d', label: '30d' },
          ]}
        />
        <Badge tone={outages.length > 0 ? 'warn' : 'ok'}>
          {outages.length} outage{outages.length === 1 ? '' : 's'}
        </Badge>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-4 space-y-2">
        <span className="text-xs font-medium text-[var(--text)] block">
          Outages Timeline ({range})
        </span>
        <OutageTickBar outages={outages} rangeDays={days} />
      </div>

      {outages.length === 0 ? (
        <EmptyState
          title="No outages recorded"
          description="Multi-target probes stayed reachable throughout this window."
        />
      ) : (
        <div className="space-y-2" data-testid="network-outage-list">
          {outages.map((out) => (
            <div
              key={out.id}
              className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <WifiOff className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-medium text-[var(--heading)]">
                    {format(out.startMs, 'MMM d, h:mm a')} →{' '}
                    {out.endMs ? format(out.endMs, 'h:mm a') : 'Ongoing'}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    Cause: <span className="text-[var(--text)]">{out.cause}</span> · Targets:{' '}
                    {out.targetsFailed.join(', ')}
                  </p>
                </div>
              </div>
              <Badge tone={out.endMs ? 'neutral' : 'danger'}>
                {out.endMs ? formatDurationCompact(out.durationMs) : 'Active'}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
