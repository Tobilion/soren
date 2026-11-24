import React from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Bell, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { Button } from '@/ui/primitives';
import type { RemindersFilter, RemindersViewMode } from './remindersStore';
import type { WeekStartDay } from './logic';

export function RemindersToolbarHeader({
  nowTick,
  filter,
  viewMode,
  weekStartDay,
  permState,
  isWideTwoCol,
  onFilterChange,
  onViewModeChange,
  onWeekStartChange,
  onEnableAlerts,
  onToggleForm,
}: {
  nowTick: number;
  filter: RemindersFilter;
  viewMode: RemindersViewMode;
  weekStartDay: WeekStartDay;
  permState: NotificationPermission | 'unsupported';
  isWideTwoCol: boolean;
  onFilterChange: (f: RemindersFilter) => void;
  onViewModeChange: (v: RemindersViewMode) => void;
  onWeekStartChange: (day: WeekStartDay) => void;
  onEnableAlerts: () => void;
  onToggleForm: () => void;
}): React.ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div>
        <h2 className="font-serif-display text-xl font-semibold text-[var(--heading)]">
          Reminders
        </h2>
        <p className="text-xs text-[var(--text-muted)] tabular-nums">
          {format(nowTick, 'EEEE, MMM d · h:mm a')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label="Reminders view"
          className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] p-0.5"
        >
          {(['list', 'month', 'week', 'agenda'] as RemindersViewMode[]).map((v) => (
            <button
              key={v}
              type="button"
              data-testid={`reminders-view-${v}`}
              aria-pressed={viewMode === v}
              onClick={() => onViewModeChange(v)}
              className={cn(
                'px-2 py-0.5 rounded-[calc(var(--radius-sm)-2px)] text-xs capitalize cursor-pointer transition-colors',
                viewMode === v
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {v}
            </button>
          ))}
        </div>

        {(viewMode === 'month' || viewMode === 'week') && (
          <button
            type="button"
            data-testid="reminders-week-start-btn"
            onClick={() => onWeekStartChange(weekStartDay === 1 ? 0 : 1)}
            title="Toggle week start day"
            className="px-2 py-1 rounded-[var(--radius-sm)] text-[11px] bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text)] cursor-pointer"
          >
            Start: {weekStartDay === 1 ? 'Mon' : 'Sun'}
          </button>
        )}

        {(['all', 'active', 'high', 'repeating'] as RemindersFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            data-testid={`reminders-filter-${f}`}
            onClick={() => onFilterChange(f)}
            className={cn(
              'px-2.5 py-1 rounded-[var(--radius-sm)] text-xs capitalize cursor-pointer border transition-colors',
              filter === f
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-transparent font-medium'
                : 'bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]',
            )}
          >
            {f}
          </button>
        ))}

        {permState === 'default' && (
          <Button size="sm" variant="secondary" onClick={onEnableAlerts}>
            <Bell className="w-3.5 h-3.5" />
            Alerts
          </Button>
        )}

        {!isWideTwoCol && (
          <Button
            size="sm"
            variant="primary"
            data-testid="reminders-new-btn"
            onClick={onToggleForm}
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </Button>
        )}
      </div>
    </div>
  );
}

export function RemindersMissedBanner({
  items,
  onDismiss,
  onComplete,
  onSnooze15,
  onRunAction,
}: {
  items: ReminderItem[];
  onDismiss: () => void;
  onComplete: (id: string) => void;
  onSnooze15: (id: string) => void;
  onRunAction: (id: string) => void;
}): React.ReactElement | null {
  if (items.length === 0) return null;
  return (
    <div
      data-testid="reminders-missed-banner"
      className="rounded-[var(--radius-md)] border border-[var(--warn)]/40 bg-[var(--warn-soft)] p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--heading)]">
          <AlertTriangle className="w-4 h-4 text-[var(--warn)]" />
          <span>Missed while away ({items.length})</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] text-[var(--text-muted)] hover:underline cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <div className="space-y-1.5">
        {items.slice(0, 4).map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--text)]">{m.title}</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="secondary" onClick={() => onComplete(m.id)}>
                Mark done
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onSnooze15(m.id)}>
                Snooze 15m
              </Button>
              {m.action.type !== 'none' && (
                <Button size="sm" variant="primary" onClick={() => onRunAction(m.id)}>
                  Run action
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
