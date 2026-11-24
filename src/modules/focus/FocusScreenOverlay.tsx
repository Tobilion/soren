import React from 'react';
import { Maximize2, Minimize2, Pause, Play, Square } from 'lucide-react';
import { nowMs } from '@/core/clock';
import { resolveLinkableEntity } from '@/core/study/linkableEntities';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { computeActiveElapsedMs, formatStopwatchClock } from '@/services/focus/focusMath';
import { Badge, Button } from '@/ui/primitives';

export function FocusScreenOverlay(): React.ReactElement | null {
  const active = useFocusRuntime((s) => s.active);
  const open = useFocusRuntime((s) => s.focusScreenOpen);
  const pauseSession = useFocusRuntime((s) => s.pauseSession);
  const resumeSession = useFocusRuntime((s) => s.resumeSession);
  const completeSession = useFocusRuntime((s) => s.completeSession);
  const setFocusScreenOpen = useFocusRuntime((s) => s.setFocusScreenOpen);

  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    if (!open || !active) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [open, active]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFocusScreenOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setFocusScreenOpen]);

  if (!open || !active) return null;

  const elapsed = computeActiveElapsedMs(active, nowMs());
  const displayMs = active.plannedMs ? Math.max(0, active.plannedMs - elapsed) : elapsed;
  const linked = resolveLinkableEntity(active.linkedRef);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus Screen"
      data-testid="focus-screen-overlay"
      className="fixed inset-0 z-[var(--z-modal)] flex flex-col items-center justify-center bg-[var(--bg)]/95 backdrop-blur-xl p-8 text-center select-none"
    >
      <div className="max-w-lg w-full space-y-6">
        <div className="flex items-center justify-center gap-2">
          <Badge tone="accent">{active.kind === 'pomodoro' ? 'Pomodoro' : 'Deep Focus'}</Badge>
          {linked && <Badge tone={linked.deleted ? 'warn' : 'neutral'}>{linked.label}</Badge>}
        </div>

        <h1 className="font-serif-display text-3xl font-semibold text-[var(--heading)]">
          {active.label}
        </h1>

        <div className="text-6xl font-mono-code font-semibold tabular-nums text-[var(--heading)] tracking-tight">
          {formatStopwatchClock(displayMs)}
        </div>

        <div className="flex items-center justify-center gap-3">
          {active.pausedAt !== null ? (
            <Button size="lg" variant="primary" onClick={resumeSession}>
              <Play className="w-4 h-4 mr-1.5" /> Resume
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={pauseSession}>
              <Pause className="w-4 h-4 mr-1.5" /> Pause
            </Button>
          )}
          <Button size="lg" variant="danger" onClick={() => void completeSession()}>
            <Square className="w-4 h-4 mr-1.5" /> Complete
          </Button>
        </div>

        <Button size="sm" variant="ghost" onClick={() => setFocusScreenOpen(false)}>
          <Minimize2 className="w-3.5 h-3.5 mr-1" /> Exit Focus Screen (Esc)
        </Button>
      </div>
    </div>
  );
}

export function FocusScreenLaunchButton(): React.ReactElement | null {
  const active = useFocusRuntime((s) => s.active);
  const setFocusScreenOpen = useFocusRuntime((s) => s.setFocusScreenOpen);
  if (!active) return null;
  return (
    <Button size="sm" variant="secondary" onClick={() => setFocusScreenOpen(true)}>
      <Maximize2 className="w-3.5 h-3.5 mr-1" /> Focus Screen
    </Button>
  );
}
