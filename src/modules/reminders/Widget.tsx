import React from 'react';
import { nowMs } from '@/core/clock';
import type { WidgetProps } from '@/contract';
import { Button } from '@/ui/primitives';
import { formatReminderDueLabel, groupReminders } from './logic';
import { useRemindersStore } from './remindersStore';

export function RemindersWidget({ onExpand }: WidgetProps): React.ReactElement {
  const reminders = useRemindersStore((s) => s.reminders);
  const startScheduler = useRemindersStore((s) => s.startScheduler);
  const completeReminder = useRemindersStore((s) => s.completeReminder);

  React.useEffect(() => startScheduler(), [startScheduler]);

  const groups = React.useMemo(() => groupReminders(reminders, nowMs()), [reminders]);
  const upcoming = [
    ...groups.overdue,
    ...groups.today,
    ...groups.tomorrow,
    ...groups.later,
  ].slice(0, 4);

  return (
    <div
      data-testid="reminders-compact-widget"
      className="p-3.5 h-full flex flex-col justify-between gap-3"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--heading)]">Due soon</p>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {groups.overdue.length} missed · {groups.today.length} today
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={onExpand}>
          Expand
        </Button>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto">
        {upcoming.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">Nothing due soon.</p>
        ) : (
          upcoming.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--surface-2)] text-xs"
            >
              <button
                type="button"
                onClick={() => void completeReminder(item.id)}
                className="truncate text-left text-[var(--text)] hover:text-[var(--accent)] cursor-pointer"
                title="Click to complete"
              >
                {item.title}
              </button>
              <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                {formatReminderDueLabel(item, nowMs())}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
