import React from 'react';
import { format } from 'date-fns';
import { Bell, BellOff, ChevronDown, Clock, Plus, Search } from 'lucide-react';
import type { NetworkPulseSample } from '@/contract';
import { nowDate, nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import { useServiceStatusStore } from '@/core/services/serviceStatusStore';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { computeActiveElapsedMs, formatStopwatchClock } from '@/services/focus/focusMath';
import { getServices } from '@/services';
import { SOREN_MARK_SVG } from '@/shell/brand/soren-mark.svg';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useNotificationStore } from '@/shell/Notifications/notificationStore';
import { Menu } from '@/ui/primitives';

export function TopBar(): React.ReactElement {
  const [now, setNow] = React.useState(() => nowDate());
  const [pulse, setPulse] = React.useState<NetworkPulseSample | null>(null);
  const [pulseError, setPulseError] = React.useState<string | null>(null);

  const workspaces = useLayoutStore((s) => s.workspaces);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);
  const switchWorkspace = useLayoutStore((s) => s.switchWorkspace);

  const notifications = useNotificationStore((s) => s.items);
  const dnd = useNotificationStore((s) => s.dnd);
  const togglePanel = useNotificationStore((s) => s.togglePanel);

  const activeFocus = useFocusRuntime((s) => s.active);
  const [, setFocusTick] = React.useState(0);

  const serviceStatuses = useServiceStatusStore((s) => s.statuses);
  const retryService = useServiceStatusStore((s) => s.retry);
  React.useEffect(() => {
    void useServiceStatusStore.getState().hydrate();
  }, []);

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(nowDate()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  React.useEffect(() => {
    if (!activeFocus || activeFocus.pausedAt !== null) return;
    const id = window.setInterval(() => setFocusTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeFocus]);

  React.useEffect(() => {
    const unsubscribe = getServices().network.subscribePulse((res) => {
      if (res.ok) {
        setPulse(res.value);
        setPulseError(null);
      } else {
        setPulse(null);
        setPulseError(res.error.code === 'OFFLINE' ? 'Offline' : res.error.message);
      }
    });
    return unsubscribe;
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0];

  const statusToneClass = !pulse
    ? 'bg-[var(--danger)]'
    : pulse.status === 'degraded'
      ? 'bg-[var(--warn)]'
      : 'bg-[var(--ok)]';

  const focusClockLabel = activeFocus
    ? (() => {
        const elapsed = computeActiveElapsedMs(activeFocus, nowMs());
        const ms = activeFocus.plannedMs ? Math.max(0, activeFocus.plannedMs - elapsed) : elapsed;
        return formatStopwatchClock(ms);
      })()
    : null;

  const bootingServices = serviceStatuses.filter(
    (s) => s.state === 'starting' || s.state === 'degraded' || s.state === 'failed',
  );
  const serviceChipLabel =
    bootingServices.length > 0
      ? `${bootingServices[0]!.id} ${bootingServices[0]!.state}…`
      : 'Services ready';

  return (
    <header
      data-testid="soren-topbar"
      className="soren-titlebar fixed top-0 left-0 right-0 z-[var(--z-topbar)] h-9 px-4 flex items-center justify-between select-none border-b border-[var(--border)] bg-[var(--topbar-bg)] backdrop-blur-[var(--glass-blur)]"
    >
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <span
            className="w-4 h-4 text-[var(--heading)] inline-flex items-center justify-center"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: SOREN_MARK_SVG }}
          />
          <span className="text-sm font-semibold tracking-tight text-[var(--text)] whitespace-nowrap">
            Soren
          </span>
        </div>

        <Menu
          trigger={
            <button
              type="button"
              data-hit-target="topbar"
              aria-label={`Switch workspace (current: ${activeWorkspace?.name ?? 'Main'})`}
              className="inline-flex items-center gap-1 min-h-8 min-w-8 px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"
            >
              <span>{activeWorkspace?.name ?? 'Main'}</span>
              <ChevronDown className="w-3 h-3" aria-hidden="true" />
            </button>
          }
          items={workspaces.map((ws) => ({
            id: ws.id,
            label: ws.id === activeWorkspaceId ? `${ws.name} (active)` : ws.name,
            onSelect: () => switchWorkspace(ws.id),
          }))}
        />
      </div>

      <div
        data-topbar-right="true"
        className="flex items-center gap-2 text-xs text-[var(--text-muted)] shrink-0"
      >
        {focusClockLabel && activeFocus && (
          <button
            type="button"
            data-hit-target="topbar"
            data-testid="topbar-focus-badge"
            aria-label={`Active focus session ${activeFocus.label} (${focusClockLabel}), click to open Focus`}
            onClick={() => eventBus.emit('window.open', { appId: 'focus' })}
            className="inline-flex items-center gap-1.5 min-h-8 min-w-8 px-2 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium tabular-nums cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {activeFocus.label} · {focusClockLabel}
            </span>
          </button>
        )}

        <Menu
          trigger={
            <button
              type="button"
              data-hit-target="topbar"
              data-testid="topbar-service-chip"
              aria-label={`Service status: ${serviceChipLabel}`}
              className="inline-flex items-center gap-1.5 min-h-8 min-w-8 px-2 rounded-[var(--radius-sm)] text-xs text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  bootingServices.length === 0
                    ? 'bg-[var(--ok)]'
                    : bootingServices.some((s) => s.state === 'failed')
                      ? 'bg-[var(--danger)]'
                      : 'bg-[var(--warn)]'
                }`}
                aria-hidden="true"
              />
              <span>{serviceChipLabel}</span>
            </button>
          }
          items={serviceStatuses.map((status) => ({
            id: status.id,
            label: `${status.id}: ${status.state}${status.detail ? ` — ${status.detail}` : ''}${
              status.retryable ? ' (click to retry)' : ''
            }`,
            onSelect: () => {
              if (status.retryable) retryService(status.id);
            },
          }))}
        />

        <span className="tabular-nums font-medium text-[var(--text)] whitespace-nowrap px-1">
          {format(now, 'h:mm a')}
        </span>

        <button
          type="button"
          data-hit-target="topbar"
          aria-label="Open Command Palette"
          onClick={() => eventBus.emit('palette.open', {})}
          className="inline-flex items-center justify-center min-h-8 min-w-8 px-2 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-hit-target="topbar"
          onClick={() => eventBus.emit('window.open', { appId: 'network' })}
          aria-label="Open Network monitor"
          className="inline-flex items-center gap-1.5 min-h-8 min-w-8 px-2 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusToneClass}`} aria-hidden="true" />
          <span className="tabular-nums">
            {pulse ? `${pulse.latencyMs} ms` : (pulseError ?? 'Offline')}
          </span>
        </button>

        <button
          type="button"
          data-hit-target="topbar"
          data-testid="topbar-bell"
          aria-label={`Notifications (${unreadCount} unread)`}
          onClick={togglePanel}
          className="inline-flex items-center justify-center gap-1 min-h-8 min-w-8 px-2 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
        >
          {dnd ? (
            <BellOff className="w-3.5 h-3.5 text-[var(--warn)]" aria-hidden="true" />
          ) : (
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span data-testid="topbar-bell-count" className="tabular-nums font-medium">
            {unreadCount}
          </span>
        </button>

        <button
          type="button"
          data-hit-target="topbar"
          aria-label="Quick capture"
          onClick={() => {
            eventBus.emit('window.open', { appId: 'notes' });
            eventBus.emit('quickCapture.trigger', { source: 'topbar' });
          }}
          className="inline-flex items-center justify-center min-h-8 min-w-8 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] text-[var(--text)] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
