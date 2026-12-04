import React from 'react';
import { Activity, Gauge, Wifi, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button } from '@/ui/primitives';
import { formatOutageDuration } from './logic/networkSkills';
import type { ConsoleNetworkMessage } from './logic/chat';

export interface NetworkCardProps {
  message: ConsoleNetworkMessage;
  busy: boolean;
  onRunSpeedTest: () => void;
}

function formatMbps(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)} Mbps`;
}

function formatMs(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)} ms`;
}

function formatPercent(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)}%`;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CardShell({
  children,
  testId,
  tone = 'default',
}: {
  children: React.ReactNode;
  testId: string;
  tone?: 'default' | 'danger';
}): React.ReactElement {
  return (
    <div
      data-testid={testId}
      className={cn(
        'rounded-[var(--radius-md)] border p-3 space-y-2',
        tone === 'danger'
          ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
          : 'border-[var(--border)] bg-[var(--surface-2)]',
      )}
    >
      {children}
    </div>
  );
}

function StatusCard({
  message,
}: {
  message: ConsoleNetworkMessage;
}): React.ReactElement {
  if (message.state === 'loading') {
    return (
      <CardShell testId="console-network-status-card">
        <p className="text-xs text-[var(--text-muted)]">Checking your connection…</p>
      </CardShell>
    );
  }
  if (message.state === 'error' || !message.status) {
    return (
      <CardShell testId="console-network-status-card" tone="danger">
        <p className="text-xs text-[var(--text)]" role="alert">
          {message.error ?? 'Could not read the latest connection sample.'}
        </p>
      </CardShell>
    );
  }

  const status = message.status;
  const online = status.status === 'active';
  const degraded = status.status === 'degraded';
  const Icon = online || degraded ? Wifi : WifiOff;
  return (
    <CardShell testId="console-network-status-card">
      <div className="flex flex-wrap items-center gap-2">
        <Icon
          className={cn(
            'w-4 h-4 shrink-0',
            online
              ? 'text-[var(--ok)]'
              : degraded
                ? 'text-[var(--warn)]'
                : 'text-[var(--danger)]',
          )}
          aria-hidden="true"
        />
        <span className="text-sm font-medium text-[var(--text)]">
          {online ? 'You are online' : degraded ? 'Connection degraded' : 'You are offline'}
        </span>
        <Badge tone={online ? 'ok' : degraded ? 'warn' : 'danger'}>
          {status.status}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="block text-[var(--text-muted)]">Ping</span>
          <span
            data-testid="console-network-latency"
            className="font-medium tabular-nums text-[var(--text)]"
          >
            {formatMs(status.latencyMs)}
          </span>
        </div>
        <div>
          <span className="block text-[var(--text-muted)]">Download</span>
          <span className="font-medium tabular-nums text-[var(--text)]">
            {formatMbps(status.downMbps)}
          </span>
        </div>
      </div>
      <p className="text-[10px] text-[var(--text-muted)]">
        Engine: {status.engine} · checked {formatTime(status.timestamp)}
      </p>
    </CardShell>
  );
}

function OutageCard({
  message,
}: {
  message: ConsoleNetworkMessage;
}): React.ReactElement {
  const title = message.skill === 'last_outage' ? 'Last outage' : 'Outages today';
  if (message.state === 'loading') {
    return (
      <CardShell testId="console-network-outage-card">
        <p className="text-xs text-[var(--text-muted)]">Checking outage history…</p>
      </CardShell>
    );
  }
  if (message.state === 'error') {
    return (
      <CardShell testId="console-network-outage-card" tone="danger">
        <p className="text-xs text-[var(--text)]" role="alert">
          {message.error ?? 'Could not read outage history.'}
        </p>
      </CardShell>
    );
  }

  const outages = message.outages ?? [];
  return (
    <CardShell testId="console-network-outage-card">
      <div className="flex items-center gap-2">
        <Activity className="w-4 h-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <span className="text-sm font-medium text-[var(--text)]">{title}</span>
      </div>
      {outages.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          {message.skill === 'last_outage'
            ? 'No outages recorded in the last 30 days.'
            : 'No outages today.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {outages.map((outage) => (
            <li
              key={outage.id}
              data-testid="console-network-outage-item"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text)]">
                  {formatTime(outage.startMs)}
                </span>
                <Badge tone="warn">{formatOutageDuration(outage.durationMs)}</Badge>
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">
                {outage.targetsFailed.length > 0
                  ? `Failed probes: ${outage.targetsFailed.join(', ')}`
                  : 'Probe targets unavailable'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

function SpeedTestCard({
  message,
  busy,
  onRunSpeedTest,
}: {
  message: ConsoleNetworkMessage;
  busy: boolean;
  onRunSpeedTest: () => void;
}): React.ReactElement {
  const result = message.speedTest?.result;
  const progress = message.speedTest?.progress;
  const running = message.state === 'running';
  const canRun = !busy && !running;

  return (
    <CardShell
      testId="console-network-speedtest-card"
      tone={message.state === 'error' ? 'danger' : 'default'}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Gauge className="w-4 h-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <span className="text-sm font-medium text-[var(--text)]">Speed test</span>
        {running && (
          <Badge tone="accent" data-testid="console-speedtest-running">
            {progress?.phase ?? 'starting'}
          </Badge>
        )}
        {result && (
          <Badge tone={result.status === 'complete' ? 'ok' : 'warn'}>
            {result.status}
          </Badge>
        )}
      </div>

      {running && (
        <div className="space-y-1.5" data-testid="console-speedtest-progress">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text)]">
            <span>{progress?.phase ?? 'starting'}</span>
            <span className="tabular-nums">{progress?.percent ?? 0}%</span>
          </div>
          <div className="h-1 rounded bg-[var(--border)] overflow-hidden">
            <div
              className="h-1 rounded bg-[var(--accent)] transition-[width]"
              style={{ width: `${Math.max(0, Math.min(100, progress?.percent ?? 0))}%` }}
            />
          </div>
        </div>
      )}

      {result && (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="block text-[var(--text-muted)]">Download</span>
            <span className="font-medium tabular-nums text-[var(--text)]">
              {formatMbps(result.downMbps)}
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Upload</span>
            <span className="font-medium tabular-nums text-[var(--text)]">
              {formatMbps(result.upMbps)}
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Latency</span>
            <span className="font-medium tabular-nums text-[var(--text)]">
              {formatMs(result.latencyMs)}
            </span>
          </div>
          <div>
            <span className="block text-[var(--text-muted)]">Loss</span>
            <span className="font-medium tabular-nums text-[var(--text)]">
              {formatPercent(result.lossPct)}
            </span>
          </div>
          <p className="col-span-2 text-[10px] text-[var(--text-muted)]">
            Engine: {result.engine} · measured {formatTime(result.timestamp)}
          </p>
        </div>
      )}

      {message.state === 'error' && (
        <p className="text-xs text-[var(--text)]" role="alert">
          {message.error ?? 'The speed test failed.'}
        </p>
      )}

      <p className="text-[11px] text-[var(--text-muted)]" data-testid="console-metered-note">
        Speed tests use real network data. On a metered connection this may cost money.
        Ookla runs only after your stored consent; otherwise the NetPulse fallback measures
        latency only.
      </p>

      {!result && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={!canRun}
            data-testid="console-speedtest-run-btn"
            onClick={onRunSpeedTest}
          >
            {running ? `Running (${progress?.percent ?? 0}%)…` : 'Run speed test'}
          </Button>
        </div>
      )}
    </CardShell>
  );
}

export function NetworkCard({
  message,
  busy,
  onRunSpeedTest,
}: NetworkCardProps): React.ReactElement {
  if (message.skill === 'status') return <StatusCard message={message} />;
  if (message.skill === 'speed_test') {
    return (
      <SpeedTestCard message={message} busy={busy} onRunSpeedTest={onRunSpeedTest} />
    );
  }
  return <OutageCard message={message} />;
}
