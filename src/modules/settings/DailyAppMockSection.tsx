import React from 'react';
import { format } from 'date-fns';
import { nowMs } from '@/core/clock';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type { DailyAppFaultMode } from '@/services/mockControls/mockControls.types';
import { Badge, Button, pushToast, Segmented } from '@/ui/primitives';

export function DailyAppMockSection(): React.ReactElement {
  const clockOffsetMs = useMockControlsStore((s) => s.clockOffsetMs);
  const notesFaultMode = useMockControlsStore((s) => s.notesFaultMode);
  const remindersFaultMode = useMockControlsStore((s) => s.remindersFaultMode);
  const flashcardsFaultMode = useMockControlsStore((s) => s.flashcardsFaultMode);
  const toolboxFaultMode = useMockControlsStore((s) => s.toolboxFaultMode);
  const focusFaultMode = useMockControlsStore((s) => s.focusFaultMode);

  const advanceClockMs = useMockControlsStore((s) => s.advanceClockMs);
  const setClockOffsetMs = useMockControlsStore((s) => s.setClockOffsetMs);
  const setNotesFaultMode = useMockControlsStore((s) => s.setNotesFaultMode);
  const setRemindersFaultMode = useMockControlsStore((s) => s.setRemindersFaultMode);
  const setFlashcardsFaultMode = useMockControlsStore((s) => s.setFlashcardsFaultMode);
  const setToolboxFaultMode = useMockControlsStore((s) => s.setToolboxFaultMode);
  const setFocusFaultMode = useMockControlsStore((s) => s.setFocusFaultMode);

  const [, setTick] = React.useState(0);

  React.useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const displayClock = new Date(nowMs());

  const offsetMinutes = Math.round(clockOffsetMs / 60_000);

  return (
    <div
      data-testid="dev-daily-apps-controls"
      className="space-y-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[var(--heading)]">
          Apps &amp; Simulated Clock Controls
        </h3>
        <div className="flex items-center gap-1.5">
          <Badge tone={clockOffsetMs === 0 ? 'neutral' : 'warn'} data-testid="dev-clock-display">
            {format(displayClock, 'MMM d, h:mm a')}
            {offsetMinutes !== 0 ? ` (${offsetMinutes > 0 ? '+' : ''}${offsetMinutes}m)` : ''}
          </Badge>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Advance simulated scheduler clock
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            data-testid="dev-clock-plus-15m"
            onClick={() => {
              advanceClockMs(15 * 60_000);
              pushToast({ title: 'Clock advanced +15 min', tone: 'info' });
            }}
          >
            +15m
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="dev-clock-plus-1h"
            onClick={() => {
              advanceClockMs(60 * 60_000);
              pushToast({ title: 'Clock advanced +1 hour', tone: 'info' });
            }}
          >
            +1h
          </Button>
          <Button
            size="sm"
            variant="secondary"
            data-testid="dev-clock-plus-1d"
            onClick={() => {
              advanceClockMs(24 * 60 * 60_000);
              pushToast({ title: 'Clock advanced +1 day', tone: 'info' });
            }}
          >
            +1d
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setClockOffsetMs(0);
              pushToast({ title: 'Clock reset to real time', tone: 'ok' });
            }}
          >
            Reset clock
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">Notes fault mode</span>
        <Segmented<DailyAppFaultMode>
          ariaLabel="Notes fault mode"
          value={notesFaultMode}
          onValueChange={setNotesFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
            { value: 'fail-save', label: 'Storage full' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Reminders fault mode
        </span>
        <Segmented<DailyAppFaultMode>
          ariaLabel="Reminders fault mode"
          value={remindersFaultMode}
          onValueChange={setRemindersFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
            { value: 'fail-save', label: 'Fail save' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Flashcards fault mode
        </span>
        <Segmented<DailyAppFaultMode>
          ariaLabel="Flashcards fault mode"
          value={flashcardsFaultMode}
          onValueChange={setFlashcardsFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
            { value: 'fail-save', label: 'Fail save' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Toolbox fault mode
        </span>
        <Segmented<DailyAppFaultMode>
          ariaLabel="Toolbox fault mode"
          value={toolboxFaultMode}
          onValueChange={setToolboxFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-[var(--text-muted)] block">
          Focus fault mode
        </span>
        <Segmented<DailyAppFaultMode>
          ariaLabel="Focus fault mode"
          value={focusFaultMode}
          onValueChange={setFocusFaultMode}
          options={[
            { value: 'normal', label: 'Normal' },
            { value: 'empty', label: 'Empty' },
            { value: 'loading', label: 'Loading' },
            { value: 'error', label: 'Error' },
            { value: 'fail-save', label: 'Fail save' },
          ]}
        />
      </div>
    </div>
  );
}
