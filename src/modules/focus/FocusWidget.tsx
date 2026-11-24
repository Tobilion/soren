import React from 'react';
import { Clock, Pause, Play } from 'lucide-react';
import type { WidgetProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import {
  aggregateDailyFocusMinutes,
  computeActiveElapsedMs,
  formatStopwatchClock,
  toLocalDateKey,
} from '@/services/focus/focusMath';
import { Button } from '@/ui/primitives';

export function FocusWidget(_props: WidgetProps): React.ReactElement {
  const active = useFocusRuntime((s) => s.active);
  const sessions = useFocusRuntime((s) => s.sessions);
  const loadState = useFocusRuntime((s) => s.loadState);
  const load = useFocusRuntime((s) => s.load);
  const pauseSession = useFocusRuntime((s) => s.pauseSession);
  const resumeSession = useFocusRuntime((s) => s.resumeSession);
  const startSession = useFocusRuntime((s) => s.startSession);

  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (loadState === 'idle') void load();
  }, [loadState, load]);

  React.useEffect(() => {
    if (!active || active.pausedAt !== null) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const now = nowMs();
  const todayMins = aggregateDailyFocusMinutes(sessions, active, now)[toLocalDateKey(now)] ?? 0;

  return (
    <div className="h-full flex flex-col justify-between p-3 gap-2">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1 font-medium">
          <Clock className="w-3.5 h-3.5 text-[var(--accent)]" /> Focus Today
        </span>
        <span className="tabular-nums font-semibold text-[var(--heading)]">{todayMins}m</span>
      </div>

      {active ? (
        <>
          <div className="text-sm font-medium text-[var(--heading)] truncate">{active.label}</div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-lg font-mono-code font-semibold tabular-nums text-[var(--accent)]">
              {formatStopwatchClock(
                active.plannedMs
                  ? Math.max(0, active.plannedMs - computeActiveElapsedMs(active, now))
                  : computeActiveElapsedMs(active, now),
              )}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => (active.pausedAt !== null ? resumeSession() : pauseSession())}
            >
              {active.pausedAt !== null ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </>
      ) : (
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            startSession({ label: 'Deep Work', kind: 'free' });
            eventBus.emit('window.open', { appId: 'focus' });
          }}
        >
          <Play className="w-3.5 h-3.5 mr-1" /> Start 25m / Free
        </Button>
      )}
    </div>
  );
}
