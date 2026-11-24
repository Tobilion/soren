import React from 'react';
import { format } from 'date-fns';
import { CalendarPlus, Check, MoveRight, Repeat } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { Button } from '@/ui/primitives';
import { dayKeyToStartMs, formatReminderRepeatLabel, type CalendarOccurrence } from './logic';

interface CalendarDayPanelProps {
  selectedDayKey: string;
  occurrences: CalendarOccurrence[];
  onNewOnDay: (dayKey: string) => void;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
  onEdit: (item: ReminderItem) => void;
  onMoveToDate: (id: string, targetDayStartMs: number) => Promise<boolean>;
}

export function CalendarDayPanel({
  selectedDayKey,
  occurrences,
  onNewOnDay,
  onComplete,
  onReopen,
  onEdit,
  onMoveToDate,
}: CalendarDayPanelProps): React.ReactElement {
  const [movingId, setMovingId] = React.useState<string | null>(null);
  const [targetDate, setTargetDate] = React.useState(selectedDayKey);
  const dayStartMs = React.useMemo(() => dayKeyToStartMs(selectedDayKey), [selectedDayKey]);

  return (
    <aside
      data-testid="reminders-calendar-day-panel"
      aria-label={`Selected day ${format(dayStartMs, 'EEEE, MMMM d')}`}
      className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 flex flex-col gap-2.5 shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif-display text-sm font-semibold text-[var(--heading)]">
            {format(dayStartMs, 'EEEE, MMM d, yyyy')}
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {occurrences.length === 0
              ? 'No scheduled items on this day'
              : `${occurrences.length} item${occurrences.length === 1 ? '' : 's'}`}
          </p>
        </div>
        <Button
          size="sm"
          variant="primary"
          data-testid="reminders-new-on-day-btn"
          onClick={() => onNewOnDay(selectedDayKey)}
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          New reminder on this day
        </Button>
      </div>

      {occurrences.length > 0 && (
        <ul className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
          {occurrences.map((occ) => {
            const item = occ.reminder;
            const isMoving = movingId === item.id;
            return (
              <li
                key={occ.occurrenceKey}
                className={cn(
                  'rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 space-y-1.5',
                  occ.isOverdue && 'border-[var(--danger)]/40 bg-[var(--danger-soft)]/50',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className={cn(
                        'text-left text-xs font-medium text-[var(--text)] hover:text-[var(--accent)] cursor-pointer flex items-center gap-1',
                        occ.isCompleted && 'line-through opacity-60',
                      )}
                    >
                      {occ.isRepeating && (
                        <Repeat className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                      )}
                      <span className="truncate">{item.title}</span>
                    </button>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {format(occ.dueAt, 'h:mm a')} · {formatReminderRepeatLabel(item.repeat)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={occ.isCompleted ? `Reopen ${item.title}` : `Complete ${item.title}`}
                      onClick={() => (occ.isCompleted ? onReopen(item.id) : onComplete(item.id))}
                      className="px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      {occ.isCompleted ? 'Reopen' : 'Done'}
                    </button>
                    <button
                      type="button"
                      data-testid={`reminders-move-btn-${item.id}`}
                      disabled={occ.isRepeating}
                      title={
                        occ.isRepeating
                          ? 'Edit repeating rules in the reminder form'
                          : 'Move to another date'
                      }
                      onClick={() => {
                        setTargetDate(selectedDayKey);
                        setMovingId(isMoving ? null : item.id);
                      }}
                      className={cn(
                        'px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border)] inline-flex items-center gap-1',
                        occ.isRepeating
                          ? 'opacity-45 cursor-not-allowed text-[var(--text-muted)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer',
                      )}
                    >
                      <MoveRight className="w-3 h-3" />
                      Move to…
                    </button>
                  </div>
                </div>

                {isMoving && !occ.isRepeating && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const nextMs = dayKeyToStartMs(targetDate);
                      await onMoveToDate(item.id, nextMs);
                      setMovingId(null);
                    }}
                    className="flex items-center gap-2 pt-1 border-t border-[var(--border)]"
                  >
                    <input
                      type="date"
                      aria-label={`Move ${item.title} to date`}
                      data-testid={`reminders-move-date-${item.id}`}
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="h-7 px-2 text-xs rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)]"
                    />
                    <Button type="submit" size="sm" variant="primary">
                      Apply
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setMovingId(null)}
                    >
                      Cancel
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
