import React from 'react';
import { BellOff, Flag, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { formatStopwatchClock } from '@/services/focus/focusMath';
import { useTimersRuntime } from '@/services/focus/timersRuntime';
import { Badge, Button, Input, Segmented } from '@/ui/primitives';

export function TimerTool(_props: ToolProps): React.ReactElement {
  const [tab, setTab] = React.useState<'timers' | 'stopwatch'>('timers');
  const [newLabel, setNewLabel] = React.useState('Lab Quiz');
  const [newMinutes, setNewMinutes] = React.useState('5');
  const [, setTick] = React.useState(0);

  const timers = useTimersRuntime((s) => s.timers);
  const stopwatch = useTimersRuntime((s) => s.stopwatch);
  const hydrated = useTimersRuntime((s) => s.hydrated);
  const hydrate = useTimersRuntime((s) => s.hydrate);
  const createTimer = useTimersRuntime((s) => s.createTimer);
  const startTimer = useTimersRuntime((s) => s.startTimer);
  const pauseTimer = useTimersRuntime((s) => s.pauseTimer);
  const resetTimer = useTimersRuntime((s) => s.resetTimer);
  const dismissAlarm = useTimersRuntime((s) => s.dismissAlarm);
  const deleteTimer = useTimersRuntime((s) => s.deleteTimer);
  const startStopwatch = useTimersRuntime((s) => s.startStopwatch);
  const pauseStopwatch = useTimersRuntime((s) => s.pauseStopwatch);
  const lapStopwatch = useTimersRuntime((s) => s.lapStopwatch);
  const resetStopwatch = useTimersRuntime((s) => s.resetStopwatch);

  React.useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const anyVisibleTicking = tab === 'timers' ? timers.some((t) => t.running) : stopwatch.running;
  React.useEffect(() => {
    if (!anyVisibleTicking) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 250);
    return () => window.clearInterval(id);
  }, [anyVisibleTicking]);

  const now = nowMs();
  const swElapsed =
    stopwatch.accumulatedMs +
    (stopwatch.running && stopwatch.startedAt !== null ? Math.max(0, now - stopwatch.startedAt) : 0);

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 overflow-y-auto bg-[var(--surface)]" data-testid="tool-timer">
      <div className="flex items-center justify-between gap-2">
        <Segmented<'timers' | 'stopwatch'>
          ariaLabel="Timer tool mode"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: 'timers', label: `Countdowns (${timers.length}/10)` },
            { value: 'stopwatch', label: 'Stopwatch' },
          ]}
        />
      </div>

      {tab === 'timers' ? (
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTimer(newLabel, Math.max(0.1, Number(newMinutes) || 5));
            }}
            className="grid grid-cols-[1fr_72px_auto] gap-2 items-end"
          >
            <Input label="Timer label" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
            <Input label="Min" type="number" step="0.5" min="0.1" value={newMinutes} onChange={(e) => setNewMinutes(e.target.value)} />
            <Button type="submit" variant="primary" disabled={timers.length >= 10}>
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </form>

          <div className="space-y-2">
            {timers.map((t) => {
              const rem = t.running && t.endAt !== null ? Math.max(0, t.endAt - now) : t.remainingMsWhenPaused;
              return (
                <div
                  key={t.id}
                  data-timer-id={t.id}
                  className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--heading)] truncate">{t.label}</span>
                      {t.ringing && <Badge tone="danger">Ringing</Badge>}
                    </div>
                    <div className="text-lg font-mono-code font-semibold tabular-nums text-[var(--text)]">
                      {formatStopwatchClock(rem)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {t.ringing ? (
                      <Button size="sm" variant="danger" onClick={() => dismissAlarm(t.id)}>
                        <BellOff className="w-3.5 h-3.5 mr-1" /> Dismiss
                      </Button>
                    ) : t.running ? (
                      <Button size="sm" variant="secondary" onClick={() => pauseTimer(t.id)} aria-label={`Pause ${t.label}`}>
                        <Pause className="w-3.5 h-3.5" />
                      </Button>
                    ) : (
                      <Button size="sm" variant="primary" onClick={() => startTimer(t.id)} aria-label={`Start ${t.label}`}>
                        <Play className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => resetTimer(t.id)} aria-label={`Reset ${t.label}`}>
                      <RotateCcw className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteTimer(t.id)} aria-label={`Delete ${t.label}`}>
                      <Trash2 className="w-3.5 h-3.5 text-[var(--danger)]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center space-y-3">
            <div className="text-4xl font-mono-code font-semibold tabular-nums text-[var(--heading)]">
              {formatStopwatchClock(swElapsed)}
            </div>
            <div className="flex items-center justify-center gap-2">
              {stopwatch.running ? (
                <Button variant="secondary" onClick={pauseStopwatch}><Pause className="w-3.5 h-3.5 mr-1" /> Pause</Button>
              ) : (
                <Button variant="primary" onClick={startStopwatch}><Play className="w-3.5 h-3.5 mr-1" /> Start</Button>
              )}
              <Button variant="secondary" onClick={lapStopwatch}><Flag className="w-3.5 h-3.5 mr-1" /> Lap</Button>
              <Button variant="ghost" onClick={resetStopwatch}><RotateCcw className="w-3.5 h-3.5" /></Button>
            </div>
          </div>

          {stopwatch.lapsMs.length > 0 && (
            <div className="space-y-1 max-h-40 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] p-2">
              {stopwatch.lapsMs.map((lapMs, i) => (
                <div key={i} className="flex justify-between text-xs font-mono-code">
                  <span className="text-[var(--text-muted)]">Lap #{stopwatch.lapsMs.length - i}</span>
                  <span className="text-[var(--heading)]">{formatStopwatchClock(lapMs)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
