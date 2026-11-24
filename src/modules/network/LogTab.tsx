import React from 'react';
import { format } from 'date-fns';
import { Activity, AlertTriangle, WifiOff, XCircle } from 'lucide-react';
import type { NetworkLogEntry, NetworkLogFilter } from '@/services/network/network.types';
import { Badge, EmptyState, Input, Segmented } from '@/ui/primitives';

export interface LogTabProps {
  filter: NetworkLogFilter;
  onFilterChange: (filter: NetworkLogFilter) => void;
  entries: NetworkLogEntry[];
}

export function LogTab({ filter, onFilterChange, entries }: LogTabProps): React.ReactElement {
  const [search, setSearch] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.detail.toLowerCase().includes(q) ||
        e.kind.toLowerCase().includes(q),
    );
  }, [entries, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<NetworkLogFilter>
          ariaLabel="Log filter"
          value={filter}
          onValueChange={onFilterChange}
          options={[
            { value: 'all', label: 'All' },
            { value: 'tests', label: 'Tests' },
            { value: 'failed', label: 'Failed' },
            { value: 'outages', label: 'Outages' },
          ]}
        />
        <div className="w-48">
          <Input
            aria-label="Filter network log"
            placeholder="Filter events…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching log entries"
          description="Try another filter or run a speed test from Measure."
        />
      ) : (
        <div className="space-y-2" data-testid="network-log-list">
          {filtered.map((entry) => {
            const Icon =
              entry.kind === 'outage'
                ? WifiOff
                : entry.kind === 'speedtest-failed'
                  ? XCircle
                  : entry.kind === 'speedtest-partial'
                    ? AlertTriangle
                    : Activity;
            const tone =
              entry.kind === 'outage' || entry.kind === 'speedtest-failed'
                ? 'danger'
                : entry.kind === 'speedtest-partial'
                  ? 'warn'
                  : 'ok';
            const badgeLabel =
              entry.kind === 'outage'
                ? 'Outage'
                : entry.kind === 'speedtest-failed'
                  ? 'Failed test'
                  : entry.kind === 'speedtest-partial'
                    ? 'Partial test'
                    : 'Speed test';

            return (
              <div
                key={entry.id}
                className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 flex items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      tone === 'danger'
                        ? 'text-[var(--danger)]'
                        : tone === 'warn'
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--ok)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-[var(--heading)]">{entry.title}</p>
                    <p className="text-[var(--text-muted)]">{entry.detail}</p>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {format(entry.timestamp, 'MMM d, h:mm:ss a')}
                    </p>
                  </div>
                </div>
                <Badge tone={tone}>{badgeLabel}</Badge>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
