import React from 'react';
import { format } from 'date-fns';
import { Repeat } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/ui/primitives';
import { dayKeyToStartMs, formatCellAriaLabel, type CalendarOccurrence, type MonthCell } from './logic';

export function OccurrenceChip({
  occ,
  compact,
  onSelectItem,
  onDragStart,
}: {
  occ: CalendarOccurrence;
  compact?: boolean;
  onSelectItem: () => void;
  onDragStart: (e: React.DragEvent) => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      draggable={!occ.isRepeating}
      onDragStart={occ.isRepeating ? undefined : onDragStart}
      onClick={(e) => {
        e.stopPropagation();
        onSelectItem();
      }}
      title={
        occ.isRepeating
          ? `${occ.reminder.title} (${format(occ.dueAt, 'h:mm a')}) — edit repeating rules in the form`
          : `${occ.reminder.title} (${format(occ.dueAt, 'h:mm a')}) — drag to reschedule`
      }
      className={cn(
        'w-full text-left px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] leading-tight truncate flex items-center gap-1 cursor-pointer border',
        occ.isOverdue
          ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
          : 'bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]',
        occ.isCompleted && 'line-through opacity-55',
      )}
    >
      {occ.isRepeating && <Repeat className="w-2.5 h-2.5 shrink-0 text-[var(--accent)]" />}
      {!compact && (
        <span className="tabular-nums opacity-75 shrink-0">{format(occ.dueAt, 'HH:mm')}</span>
      )}
      <span className="truncate">{occ.reminder.title}</span>
    </button>
  );
}

export function CalendarWeekView({
  headingTitle,
  days,
  byDay,
  selectedDayKey,
  onSelectDayMs,
  onDropReminder,
}: {
  headingTitle: string;
  days: MonthCell[];
  byDay: Record<string, CalendarOccurrence[]>;
  selectedDayKey: string;
  onSelectDayMs: (dayMs: number, count: number) => void;
  onDropReminder: (id: string, dayMs: number) => void;
}): React.ReactElement {
  return (
    <div role="grid" aria-label={headingTitle} className="grid grid-cols-7 gap-2 min-h-[190px]">
      {days.map((day) => {
        const dayOccs = byDay[day.dateKey] ?? [];
        const isSelected = selectedDayKey === day.dateKey;
        return (
          <div
            key={day.dateKey}
            role="gridcell"
            tabIndex={isSelected ? 0 : -1}
            aria-selected={isSelected}
            aria-label={formatCellAriaLabel(day.dayStartMs, dayOccs.length)}
            onClick={() => onSelectDayMs(day.dayStartMs, dayOccs.length)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('text/soren-reminder-id');
              if (id) onDropReminder(id, day.dayStartMs);
            }}
            className={cn(
              'rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2 flex flex-col gap-1.5 cursor-pointer',
              isSelected && 'bg-[var(--accent-soft)]/50 border-[var(--accent)]',
              day.isToday && 'ring-1 ring-[var(--accent)]',
            )}
          >
            <div className="text-xs font-semibold text-[var(--heading)] border-b border-[var(--border)] pb-1">
              {format(day.dayStartMs, 'EEE d')}
            </div>
            <div className="space-y-1 flex-1 overflow-y-auto">
              {dayOccs.map((occ) => (
                <OccurrenceChip
                  key={occ.occurrenceKey}
                  occ={occ}
                  onSelectItem={() => onSelectDayMs(day.dayStartMs, dayOccs.length)}
                  onDragStart={(e) => e.dataTransfer.setData('text/soren-reminder-id', occ.reminder.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CalendarAgendaView({
  agendaDayKeys,
  byDay,
  onSelectDayMs,
}: {
  agendaDayKeys: string[];
  byDay: Record<string, CalendarOccurrence[]>;
  onSelectDayMs: (dayMs: number, count: number) => void;
}): React.ReactElement {
  if (agendaDayKeys.length === 0) {
    return (
      <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
        <EmptyState
          title="Nothing in the next 30 days"
          description="Select a date or use quick add to schedule a reminder."
        />
      </div>
    );
  }
  return (
    <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
      {agendaDayKeys.map((key) => {
        const dayMs = dayKeyToStartMs(key);
        const dayOccs = byDay[key] ?? [];
        return (
          <div
            key={key}
            className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-1.5"
          >
            <button
              type="button"
              onClick={() => onSelectDayMs(dayMs, dayOccs.length)}
              className="text-xs font-semibold text-[var(--heading)] hover:text-[var(--accent)] cursor-pointer"
            >
              {format(dayMs, 'EEEE, MMM d')} ({dayOccs.length})
            </button>
            <div className="space-y-1">
              {dayOccs.map((occ) => (
                <OccurrenceChip
                  key={occ.occurrenceKey}
                  occ={occ}
                  onSelectItem={() => onSelectDayMs(dayMs, dayOccs.length)}
                  onDragStart={(e) => e.dataTransfer.setData('text/soren-reminder-id', occ.reminder.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
