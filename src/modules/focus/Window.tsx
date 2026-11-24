import React from 'react';
import { Clock, Download, Maximize2, Pause, Play, Square, Trash2 } from 'lucide-react';
import type { WindowProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { listLinkableEntities, resolveLinkableEntity } from '@/core/study/linkableEntities';
import type { FocusLinkedRef } from '@/services/focus/focus.types';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import {
  aggregateByLabel,
  aggregateDailyFocusMinutes,
  computeActiveElapsedMs,
  computeSessionDurationMs,
  DAY_MS,
  exportFocusSessionsCsv,
  formatStopwatchClock,
  startOfLocalDayMs,
  toLocalDateKey,
} from '@/services/focus/focusMath';
import { Badge, Button, Dialog, EmptyState, ErrorState, Input, pushToast, Skeleton } from '@/ui/primitives';

const ROW_H = 48;

export function FocusWindow(_props: WindowProps): React.ReactElement {
  const active = useFocusRuntime((s) => s.active);
  const sessions = useFocusRuntime((s) => s.sessions);
  const recentLabels = useFocusRuntime((s) => s.recentLabels);
  const loadState = useFocusRuntime((s) => s.loadState);
  const loadError = useFocusRuntime((s) => s.loadError);
  const recoveryPrompt = useFocusRuntime((s) => s.recoveryPrompt);
  const pendingSwitch = useFocusRuntime((s) => s.pendingSwitch);

  const load = useFocusRuntime((s) => s.load);
  const startSession = useFocusRuntime((s) => s.startSession);
  const confirmSwitchSession = useFocusRuntime((s) => s.confirmSwitchSession);
  const cancelSwitchSession = useFocusRuntime((s) => s.cancelSwitchSession);
  const pauseSession = useFocusRuntime((s) => s.pauseSession);
  const resumeSession = useFocusRuntime((s) => s.resumeSession);
  const completeSession = useFocusRuntime((s) => s.completeSession);
  const resolveRecovery = useFocusRuntime((s) => s.resolveRecovery);
  const deleteSession = useFocusRuntime((s) => s.deleteSession);
  const setFocusScreenOpen = useFocusRuntime((s) => s.setFocusScreenOpen);

  const [label, setLabel] = React.useState('Deep Work');
  const [plannedMin, setPlannedMin] = React.useState('25');
  const [linkKey, setLinkKey] = React.useState('');
  const [scrollTop, setScrollTop] = React.useState(0);
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    if (loadState === 'idle') void load();
  }, [loadState, load]);

  React.useEffect(() => {
    if (!active || active.pausedAt !== null) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  if (loadState === 'loading' || loadState === 'idle') {
    return (
      <div className="p-4 space-y-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <ErrorState
        title="Could not load Focus logs"
        message="Storage error while reading focus sessions."
        details={loadError ?? undefined}
        onRetry={() => void load(true)}
      />
    );
  }

  const now = nowMs();
  const linkables = listLinkableEntities();
  const dailyMap = aggregateDailyFocusMinutes(sessions, active, now);
  const todayStart = startOfLocalDayMs(now);
  const todayMinutes = dailyMap[toLocalDateKey(now)] ?? 0;

  const weekBars = Array.from({ length: 7 }, (_, i) => {
    const dayMs = todayStart - (6 - i) * DAY_MS;
    const key = toLocalDateKey(dayMs);
    const labelDay = new Date(dayMs).toLocaleDateString(undefined, { weekday: 'short' });
    return { key, labelDay, minutes: dailyMap[key] ?? 0 };
  });

  const byLabel = aggregateByLabel(sessions, todayStart - 6 * DAY_MS, now);
  const elapsed = active ? computeActiveElapsedMs(active, now) : 0;

  const firstIdx = Math.max(0, Math.floor(scrollTop / ROW_H) - 2);
  const visibleHistory = sessions.slice(firstIdx, firstIdx + 18);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(plannedMin);
    const linkedRef: FocusLinkedRef | undefined = linkKey
      ? (() => {
          const [type, ...rest] = linkKey.split(':');
          return { type: type as FocusLinkedRef['type'], id: rest.join(':') };
        })()
      : undefined;
    startSession({
      label: label.trim() || 'Deep Work',
      kind: Number.isFinite(mins) && mins > 0 ? 'pomodoro' : 'free',
      plannedMs: Number.isFinite(mins) && mins > 0 ? Math.round(mins * 60_000) : undefined,
      linkedRef,
    });
  };

  const activeLinkInfo = active ? resolveLinkableEntity(active.linkedRef) : null;

  return (
    <div className="h-full flex flex-col gap-3 p-4 overflow-y-auto bg-[var(--surface)]" data-testid="focus-window">
      {/* Header + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="font-serif-display text-base font-semibold text-[var(--heading)]">Focus &amp; Timers</h2>
          <Badge tone="accent" data-testid="focus-today-minutes">Today: {todayMinutes}m</Badge>
        </div>
        <Button
          size="sm"
          variant="ghost"
          disabled={sessions.length === 0}
          onClick={() => {
            const csv = exportFocusSessionsCsv(sessions);
            try {
              const blob = new Blob([csv], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'soren-focus-sessions.csv';
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
            } catch {
              void navigator.clipboard?.writeText(csv);
            }
            pushToast({ title: 'Exported Focus CSV', tone: 'ok' });
          }}
        >
          <Download className="w-3.5 h-3.5 mr-1" /> CSV
        </Button>
      </div>

      {/* Active Session or Start Panel */}
      {active ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--accent)] bg-[var(--surface-2)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[var(--heading)] truncate">{active.label}</span>
              {activeLinkInfo && (
                <Badge tone={activeLinkInfo.deleted ? 'warn' : 'neutral'}>{activeLinkInfo.label}</Badge>
              )}
            </div>
            <div className="text-2xl font-mono-code font-semibold tabular-nums text-[var(--accent)]">
              {formatStopwatchClock(
                active.plannedMs ? Math.max(0, active.plannedMs - elapsed) : elapsed,
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {active.pausedAt !== null ? (
              <Button size="sm" variant="primary" onClick={resumeSession}>
                <Play className="w-3.5 h-3.5 mr-1" /> Resume
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={pauseSession}>
                <Pause className="w-3.5 h-3.5 mr-1" /> Pause
              </Button>
            )}
            <Button size="sm" variant="danger" onClick={() => void completeSession()}>
              <Square className="w-3.5 h-3.5 mr-1" /> Complete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setFocusScreenOpen(true)}>
              <Maximize2 className="w-3.5 h-3.5 mr-1" /> Screen
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleStart} className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px_auto] gap-2 items-end">
            <Input label="What are you focusing on?" value={label} onChange={(e) => setLabel(e.target.value)} />
            <Input label="Target (min)" type="number" min={0} max={240} value={plannedMin} onChange={(e) => setPlannedMin(e.target.value)} />
            <Button type="submit" variant="primary" data-testid="focus-start-btn">
              <Play className="w-3.5 h-3.5 mr-1" /> Start
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Link focus session to course, topic, or note"
              value={linkKey}
              onChange={(e) => setLinkKey(e.target.value)}
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text)]"
            >
              <option value="">No linked course / note</option>
              {linkables.map((item) => (
                <option key={`${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>
                  [{item.type}] {item.label}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              {recentLabels.slice(0, 4).map((rl) => (
                <button
                  key={rl}
                  type="button"
                  onClick={() => setLabel(rl)}
                  className="text-xs px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] hover:bg-[var(--surface)] text-[var(--text-muted)] cursor-pointer"
                >
                  {rl}
                </button>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* Week Bars + By Label Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
          <span className="text-xs font-medium text-[var(--text-muted)] block">Last 7 Days (minutes)</span>
          <div className="flex items-end gap-2 h-20 pt-2">
            {weekBars.map((b) => {
              const max = Math.max(30, ...weekBars.map((x) => x.minutes));
              const pct = Math.max(6, Math.round((b.minutes / max) * 100));
              return (
                <div key={b.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full rounded-t-[3px] bg-[var(--accent)]" style={{ height: `${pct}%` }} title={`${b.labelDay}: ${b.minutes}m`} />
                  <span className="text-[10px] text-[var(--text-muted)]">{b.labelDay}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] block">By Label (7d)</span>
          {byLabel.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No completed focus sessions yet.</p>
          ) : (
            byLabel.slice(0, 4).map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <span className="truncate text-[var(--heading)]">{row.label}</span>
                <span className="tabular-nums text-[var(--text-muted)]">{row.minutes}m ({row.count})</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Virtualized Session History */}
      {sessions.length === 0 ? (
        <EmptyState
          title="No focus sessions logged"
          description="Start a session or launch Pomodoro in Toolbox to build your focus history."
        />
      ) : (
        <div
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 min-h-[140px] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] relative"
        >
          <div style={{ height: `${sessions.length * ROW_H}px`, position: 'relative' }}>
            {visibleHistory.map((item, idx) => {
              const mins = Math.max(1, Math.round(computeSessionDurationMs(item) / 60_000));
              const linked = resolveLinkableEntity(item.linkedRef);
              return (
                <div
                  key={item.id}
                  style={{ position: 'absolute', top: `${(firstIdx + idx) * ROW_H}px`, left: 0, right: 0, height: `${ROW_H}px` }}
                  className="px-3 flex items-center justify-between gap-2 border-b border-[var(--border)] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--heading)] truncate">
                      {item.label} {linked && <span className="text-[var(--text-muted)]">· {linked.label}</span>}
                    </div>
                    <div className="text-[var(--text-muted)] tabular-nums">
                      {new Date(item.startedAt).toLocaleString()} · {mins}m
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => deleteSession(item.id)} aria-label="Delete session">
                    <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reload / 12h Cap Recovery Dialog */}
      <Dialog
        open={recoveryPrompt !== null}
        onOpenChange={() => {}}
        title="Session Interrupted"
      >
        {recoveryPrompt && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text)]">
              Session ended while you were away: keep{' '}
              <strong className="tabular-nums">{recoveryPrompt.cappedMinutes} minutes</strong> or discard?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => resolveRecovery(false)}>Discard</Button>
              <Button variant="primary" onClick={() => resolveRecovery(true)}>Keep {recoveryPrompt.cappedMinutes}m</Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Switch Confirmation Dialog */}
      <Dialog open={pendingSwitch !== null} onOpenChange={(v) => !v && cancelSwitchSession()} title="Replace Active Session?">
        {pendingSwitch && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text)]">
              Save the current session and start <strong>{pendingSwitch.label}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={cancelSwitchSession}>Cancel</Button>
              <Button variant="primary" onClick={confirmSwitchSession}>Save &amp; Switch</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
