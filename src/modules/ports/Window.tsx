import React from 'react';
import { PlugZap, RefreshCw, ShieldAlert, Skull } from 'lucide-react';
import type { WindowProps } from '@/contract';
import type { PortEntry, PortProcess } from '@/contract/powerPorts';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  pushToast,
} from '@/ui/primitives';
import {
  inspectPortProcess,
  killPortProcess,
  listListeningPorts,
} from '@/services/power/ports';

type ListState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; ports: PortEntry[]; capturedAt: number };

type ConfirmState =
  | { status: 'closed' }
  | { status: 'inspecting'; pid: number }
  | { status: 'ready'; process: PortProcess }
  | { status: 'error'; message: string }
  | { status: 'killing'; process: PortProcess };

export function PortsWindow(_props: WindowProps): React.ReactElement {
  const [list, setList] = React.useState<ListState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = React.useState(0);
  const [filter, setFilter] = React.useState('');
  const [confirm, setConfirm] = React.useState<ConfirmState>({ status: 'closed' });

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await listListeningPorts();
      if (cancelled) return;
      if (!result.ok) {
        setList({ status: 'error', message: result.error.message });
        return;
      }
      setList({
        status: 'ready',
        ports: result.value.ports,
        capturedAt: result.value.capturedAt,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = () => {
    setList({ status: 'loading' });
    setReloadToken((value) => value + 1);
  };

  const requestKill = async (entry: PortEntry) => {
    setConfirm({ status: 'inspecting', pid: entry.pid });
    const result = await inspectPortProcess(entry.pid);
    if (!result.ok) {
      setConfirm({ status: 'error', message: result.error.message });
      return;
    }
    setConfirm({ status: 'ready', process: result.value });
  };

  const confirmKill = async (process: PortProcess) => {
    setConfirm({ status: 'killing', process });
    const result = await killPortProcess(process.pid, process.name, process.path);
    if (!result.ok) {
      setConfirm({ status: 'error', message: result.error.message });
      return;
    }
    setConfirm({ status: 'closed' });
    pushToast({ title: `Stopped ${process.name}`, description: `PID ${process.pid}`, tone: 'ok' });
    refresh();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r') {
      event.preventDefault();
      refresh();
    }
  };

  const ports = list.status === 'ready' ? list.ports : [];
  const query = filter.trim().toLowerCase();
  const visible = query
    ? ports.filter(
        (entry) =>
          String(entry.port).includes(query) ||
          entry.processName.toLowerCase().includes(query) ||
          String(entry.pid).includes(query) ||
          entry.localAddress.toLowerCase().includes(query),
      )
    : ports;

  const dialogOpen = confirm.status !== 'closed';
  const confirmedProcess =
    confirm.status === 'ready' || confirm.status === 'killing' ? confirm.process : null;

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-[var(--surface)]"
      onKeyDown={handleKeyDown}
      aria-keyshortcuts="Control+R"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <PlugZap className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">
            Port Manager
          </h2>
          {list.status === 'ready' && (
            <span className="text-xs text-[var(--text-muted)]">
              {list.ports.length} listening
            </span>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="port-filter">
            Filter ports
          </label>
          <Input
            id="port-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter port, process or PID"
            className="h-9 w-56"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={refresh}
            disabled={list.status === 'loading'}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
        {list.status === 'loading' && (
          <div className="space-y-2" data-testid="ports-loading">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        )}

        {list.status === 'error' && (
          <ErrorState
            title="Could not read listening ports"
            message={list.message}
            onRetry={refresh}
          />
        )}

        {list.status === 'ready' && ports.length === 0 && (
          <EmptyState
            title="No listening ports"
            description="No TCP or UDP sockets are currently listening. Refresh after starting a dev server."
            actionLabel="Refresh"
            onAction={refresh}
          />
        )}

        {list.status === 'ready' && ports.length > 0 && visible.length === 0 && (
          <EmptyState
            title="No matching ports"
            description="Clear the filter to see every listening socket."
            actionLabel="Clear filter"
            onAction={() => setFilter('')}
          />
        )}

        {list.status === 'ready' && visible.length > 0 && (
          <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[var(--surface-2)] text-left text-xs text-[var(--text-muted)]">
                  <th scope="col" className="px-3 py-2 font-medium">Port</th>
                  <th scope="col" className="px-3 py-2 font-medium">Proto</th>
                  <th scope="col" className="px-3 py-2 font-medium">Address</th>
                  <th scope="col" className="px-3 py-2 font-medium">Process</th>
                  <th scope="col" className="px-3 py-2 font-medium">PID</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visible.map((entry) => (
                  <tr
                    key={`${entry.protocol}:${entry.localAddress}:${entry.pid}`}
                    className="bg-[var(--surface)] hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-3 py-2 font-mono-code tabular-nums text-[var(--text)]">
                      {entry.port}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={entry.protocol === 'TCP' ? 'accent' : 'neutral'}>
                        {entry.protocol}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 font-mono-code text-xs text-[var(--text-muted)]">
                      {entry.localAddress}
                    </td>
                    <td className="px-3 py-2 text-[var(--text)]">
                      {entry.processName || (
                        <span className="text-[var(--text-muted)]">Unknown</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono-code tabular-nums text-[var(--text-muted)]">
                      {entry.pid}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void requestKill(entry)}
                        aria-label={`Stop ${entry.processName || 'process'} on port ${entry.port}`}
                      >
                        <Skull className="h-3.5 w-3.5" aria-hidden="true" />
                        Stop
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {list.status === 'ready' && (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Read with <code className="font-mono-code">netstat -ano</code> and{' '}
            <code className="font-mono-code">tasklist</code>. No administrator rights are used.
          </p>
        )}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) setConfirm({ status: 'closed' });
        }}
        title="Stop process"
        description="The process is re-checked immediately before it is terminated."
      >
        {confirm.status === 'inspecting' && (
          <div className="space-y-2" data-testid="ports-inspecting">
            <Skeleton className="h-6" />
            <Skeleton className="h-16" />
          </div>
        )}

        {confirm.status === 'error' && (
          <ErrorState
            title="Could not stop the process"
            message={confirm.message}
            onRetry={() => setConfirm({ status: 'closed' })}
          />
        )}

        {confirmedProcess && (
          <div className="space-y-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-[var(--text-muted)]">Name</dt>
              <dd className="font-mono-code text-[var(--text)]">{confirmedProcess.name}</dd>
              <dt className="text-[var(--text-muted)]">PID</dt>
              <dd className="font-mono-code tabular-nums text-[var(--text)]">
                {confirmedProcess.pid}
              </dd>
              <dt className="text-[var(--text-muted)]">Path</dt>
              <dd className="break-all font-mono-code text-xs text-[var(--text)]">
                {confirmedProcess.path ?? 'Path unavailable'}
              </dd>
            </dl>
            {confirmedProcess.protected && (
              <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--warn-soft)] px-3 py-2 text-sm text-[var(--warn)]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Protected: {confirmedProcess.protectedReason ?? 'this process cannot be stopped'}.
                </span>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirm({ status: 'closed' })}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={
                  confirm.status === 'killing' ||
                  confirmedProcess.protected ||
                  !confirmedProcess.path
                }
                onClick={() => void confirmKill(confirmedProcess)}
              >
                {confirm.status === 'killing' ? 'Stopping…' : 'Stop process'}
              </Button>
            </div>
            {!confirmedProcess.path && !confirmedProcess.protected && (
              <p className="text-xs text-[var(--text-muted)]">
                The executable path could not be read, so the PID-reuse re-check cannot prove
                identity. Nothing will be killed.
              </p>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
