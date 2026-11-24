import React from 'react';
import { Coffee, Pause, Play, Square } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { computeActiveElapsedMs, formatStopwatchClock } from '@/services/focus/focusMath';
import { Badge, Button, Input, Segmented, Toggle } from '@/ui/primitives';

type PomoPhase = 'work' | 'short-break' | 'long-break';

export function PomodoroTool(_props: ToolProps): React.ReactElement {
  const active = useFocusRuntime((s) => s.active);
  const settings = useFocusRuntime((s) => s.settings);
  const startSession = useFocusRuntime((s) => s.startSession);
  const pauseSession = useFocusRuntime((s) => s.pauseSession);
  const resumeSession = useFocusRuntime((s) => s.resumeSession);
  const completeSession = useFocusRuntime((s) => s.completeSession);
  const updateSettings = useFocusRuntime((s) => s.updateSettings);

  const [phase, setPhase] = React.useState<PomoPhase>('work');
  const [completedCycles, setCompletedCycles] = React.useState(0);
  const [customLabel, setCustomLabel] = React.useState('Pomodoro Sprint');
  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!active || active.pausedAt !== null) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const phaseMinutes =
    phase === 'work'
      ? settings.pomoWorkMin
      : phase === 'short-break'
        ? settings.pomoBreakMin
        : settings.pomoLongBreakMin;

  const isPomoRunning = Boolean(active && active.kind === 'pomodoro');
  const remainingMs = React.useMemo(() => {
    if (isPomoRunning && active) {
      const elapsed = computeActiveElapsedMs(active, nowMs());
      return Math.max(0, (active.plannedMs ?? phaseMinutes * 60_000) - elapsed);
    }
    return phaseMinutes * 60_000;
  }, [isPomoRunning, active, phaseMinutes]);

  const startCurrentPhase = (targetPhase = phase) => {
    const mins =
      targetPhase === 'work'
        ? settings.pomoWorkMin
        : targetPhase === 'short-break'
          ? settings.pomoBreakMin
          : settings.pomoLongBreakMin;
    startSession({
      label: targetPhase === 'work' ? customLabel.trim() || 'Pomodoro Focus' : 'Pomodoro Break',
      kind: 'pomodoro',
      plannedMs: mins * 60_000,
      forceSwitch: true,
    });
  };

  const finishAndAdvance = () => {
    void completeSession();
    if (phase === 'work') {
      const nextCount = completedCycles + 1;
      setCompletedCycles(nextCount);
      const nextPhase: PomoPhase =
        nextCount % settings.pomoCyclesBeforeLong === 0 ? 'long-break' : 'short-break';
      setPhase(nextPhase);
      if (settings.pomoAutoStartNext) startCurrentPhase(nextPhase);
    } else {
      setPhase('work');
      if (settings.pomoAutoStartNext) startCurrentPhase('work');
    }
  };

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 overflow-y-auto bg-[var(--surface)]" data-testid="tool-pomodoro">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<PomoPhase>
          ariaLabel="Pomodoro phase"
          value={phase}
          onValueChange={(next) => {
            if (!isPomoRunning) setPhase(next);
          }}
          options={[
            { value: 'work', label: `Work (${settings.pomoWorkMin}m)` },
            { value: 'short-break', label: `Break (${settings.pomoBreakMin}m)` },
            { value: 'long-break', label: `Long (${settings.pomoLongBreakMin}m)` },
          ]}
        />
        <Badge tone="accent">Cycle #{completedCycles % settings.pomoCyclesBeforeLong + 1}/{settings.pomoCyclesBeforeLong}</Badge>
      </div>

      <div className="rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-2)] p-5 flex flex-col items-center gap-3 text-center">
        <Coffee className="w-6 h-6 text-[var(--accent)]" />
        <div className="text-4xl font-mono-code font-semibold tabular-nums text-[var(--heading)]">
          {formatStopwatchClock(remainingMs)}
        </div>
        {!isPomoRunning ? (
          <div className="w-full max-w-xs space-y-2">
            <Input value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} aria-label="Pomodoro session label" />
            <Button variant="primary" className="w-full" onClick={() => startCurrentPhase(phase)} data-testid="pomo-start-btn">
              <Play className="w-3.5 h-3.5 mr-1.5" /> Start {phase === 'work' ? 'Focus' : 'Break'}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => (active?.pausedAt !== null ? resumeSession() : pauseSession())}
            >
              {active?.pausedAt !== null ? <Play className="w-3.5 h-3.5 mr-1" /> : <Pause className="w-3.5 h-3.5 mr-1" />}
              {active?.pausedAt !== null ? 'Resume' : 'Pause'}
            </Button>
            <Button size="sm" variant="primary" onClick={finishAndAdvance}>
              <Square className="w-3.5 h-3.5 mr-1" /> Finish Phase
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <Input label="Work" type="number" min={1} max={120} value={settings.pomoWorkMin} onChange={(e) => updateSettings({ pomoWorkMin: Math.max(1, Number(e.target.value) || 25) })} />
          <Input label="Break" type="number" min={1} max={60} value={settings.pomoBreakMin} onChange={(e) => updateSettings({ pomoBreakMin: Math.max(1, Number(e.target.value) || 5) })} />
          <Input label="Long" type="number" min={1} max={90} value={settings.pomoLongBreakMin} onChange={(e) => updateSettings({ pomoLongBreakMin: Math.max(1, Number(e.target.value) || 15) })} />
        </div>
        <Toggle
          label="Auto-start next phase"
          checked={settings.pomoAutoStartNext}
          onCheckedChange={(v) => updateSettings({ pomoAutoStartNext: v })}
        />
      </div>
    </div>
  );
}
