import React from 'react';
import { Check, Clock, Pencil, Play, Repeat, RotateCcw, Trash2 } from 'lucide-react';
import { formatReminderActionSummary } from '@/core/scheduler/dispatchReminder';
import type { SnoozeOption } from '@/core/scheduler/scheduler';
import { cn } from '@/lib/utils';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { Badge, Menu } from '@/ui/primitives';
import { formatReminderDueLabel, formatReminderRepeatLabel } from './logic';

interface ReminderRowProps {
  item: ReminderItem;
  tone: 'overdue' | 'normal' | 'done';
  nowTick: number;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
  onSnooze: (id: string, option: SnoozeOption) => void;
  onEdit: (item: ReminderItem) => void;
  onDelete: (id: string) => void;
  onRunAction: (id: string) => void;
}

export function ReminderRow({
  item,
  tone,
  nowTick,
  onComplete,
  onReopen,
  onSnooze,
  onEdit,
  onDelete,
  onRunAction,
}: ReminderRowProps): React.ReactElement {
  const done = item.completedAt !== null;
  const dueText = done ? 'Completed' : formatReminderDueLabel(item, nowTick);

  return (
    <div
      data-testid={`reminder-row-${item.id}`}
      className="group flex items-start justify-between gap-2.5 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 transition-colors"
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Reopen ${item.title}` : `Complete ${item.title}`}
          onClick={() => (done ? onReopen(item.id) : onComplete(item.id))}
          className={cn(
            'mt-0.5 w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-colors',
            done
              ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]'
              : item.missed || tone === 'overdue'
                ? 'border-[var(--danger)] hover:bg-[var(--danger-soft)]'
                : 'border-[var(--border-strong)] hover:border-[var(--accent)]',
          )}
        >
          {done && <Check className="w-3 h-3" />}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'text-sm font-medium',
                done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]',
              )}
            >
              {item.title}
            </span>
            {item.missed && !done && <Badge tone="danger">Missed</Badge>}
            {item.priority === 'high' && !done && <Badge tone="warn">High</Badge>}
          </div>

          {(item.repeat !== 'none' || item.action.type !== 'none') && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
              {item.repeat !== 'none' && (
                <span className="inline-flex items-center gap-0.5">
                  <Repeat className="w-3 h-3" />
                  {formatReminderRepeatLabel(item.repeat)}
                </span>
              )}
              {item.action.type !== 'none' && (
                <button
                  type="button"
                  data-testid={`reminder-run-action-${item.id}`}
                  onClick={() => onRunAction(item.id)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-medium hover:brightness-95 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5" />
                  {formatReminderActionSummary(item.action)}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col items-end gap-1 shrink-0">
        <span
          className={cn(
            'text-xs tabular-nums whitespace-nowrap',
            done
              ? 'line-through text-[var(--text-muted)]'
              : tone === 'overdue'
                ? 'text-[var(--danger)] font-medium'
                : 'text-[var(--text-muted)]',
          )}
        >
          {dueText}
        </span>

        <div className="flex items-center gap-0.5">
          {!done ? (
            <Menu
              trigger={
                <button
                  type="button"
                  aria-label={`Snooze ${item.title}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  Snooze
                </button>
              }
              items={[
                { id: '5m', label: '5 minutes', onSelect: () => onSnooze(item.id, 5) },
                { id: '15m', label: '15 minutes', onSelect: () => onSnooze(item.id, 15) },
                { id: '60m', label: '1 hour', onSelect: () => onSnooze(item.id, 60) },
                {
                  id: 'tmrw',
                  label: 'Tomorrow 9:00 AM',
                  onSelect: () => onSnooze(item.id, 'tomorrow'),
                },
              ]}
            />
          ) : (
            <button
              type="button"
              aria-label={`Restore ${item.title}`}
              onClick={() => onReopen(item.id)}
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}

          <button
            type="button"
            aria-label={`Edit ${item.title}`}
            onClick={() => onEdit(item)}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${item.title}`}
            onClick={() => onDelete(item.id)}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
