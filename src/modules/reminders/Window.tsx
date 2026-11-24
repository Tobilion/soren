import React from 'react';
import { format } from 'date-fns';
import type { WindowProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { cn } from '@/lib/utils';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { Button, EmptyState, ErrorState, Skeleton } from '@/ui/primitives';
import { RemindersCalendarWorkspace } from './CalendarViews';
import { groupReminders, parseWhenInput } from './logic';
import { ReminderFormPane } from './ReminderFormPane';
import { ReminderRow } from './ReminderRow';
import { RemindersMissedBanner, RemindersToolbarHeader } from './RemindersParts';
import { useRemindersStore } from './remindersStore';

export { RemindersWidget } from './Widget';

function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export function RemindersWindow(_props: WindowProps): React.ReactElement {
  const s = useRemindersStore();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const listScrollRef = React.useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = React.useState(800);
  const [quickText, setQuickText] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ReminderItem | null>(null);
  const [prefillDateStr, setPrefillDateStr] = React.useState<string | null>(null);
  const [permState, setPermState] = React.useState(getNotificationPermissionState);

  const clockOffsetMs = useMockControlsStore((m) => m.clockOffsetMs);
  const remindersFaultMode = useMockControlsStore((m) => m.remindersFaultMode);
  const prevFaultRef = React.useRef(remindersFaultMode);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    setContainerWidth(el.clientWidth || 800);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { startScheduler, load: remindersLoad } = s;

  React.useEffect(() => {
    const stop = startScheduler();
    return () => stop();
  }, [startScheduler]);

  React.useEffect(() => {
    const prev = prevFaultRef.current;
    if (prev === remindersFaultMode) return;
    prevFaultRef.current = remindersFaultMode;
    if (remindersFaultMode !== 'fail-save' || prev !== 'normal') void remindersLoad(true);
  }, [remindersFaultMode, remindersLoad]);

  React.useEffect(() => {
    if (listScrollRef.current && s.scrollTop > 0) {
      listScrollRef.current.scrollTop = s.scrollTop;
    }
  }, [s.loadState, s.scrollTop]);

  const nowTick = React.useMemo(
    () => nowMs(),
    // Re-evaluate relative timestamps when clock offset, reminder list, or quick text changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clockOffsetMs, s.reminders, quickText],
  );
  const parsedPreview = React.useMemo(
    () => (quickText.trim() ? parseWhenInput(quickText, nowTick) : null),
    [quickText, nowTick],
  );
  const filteredReminders = React.useMemo(
    () =>
      s.reminders.filter((r) => {
        if (s.filter === 'active') return r.completedAt === null;
        if (s.filter === 'high') return r.completedAt === null && r.priority === 'high';
        if (s.filter === 'repeating') return r.completedAt === null && r.repeat !== 'none';
        return true;
      }),
    [s.reminders, s.filter],
  );
  const groups = React.useMemo(
    () => groupReminders(filteredReminders, nowTick),
    [filteredReminders, nowTick],
  );
  const missedBatchItems = React.useMemo(
    () => s.reminders.filter((r) => s.missedBatchIds.includes(r.id) && r.completedAt === null),
    [s.reminders, s.missedBatchIds],
  );

  if (s.loadState === 'loading' || s.loadState === 'idle') {
    return (
      <div className="p-5 space-y-3" data-testid="reminders-loading-state">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (s.loadState === 'error') {
    return (
      <div
        className="h-full flex items-center justify-center p-6"
        data-testid="reminders-error-state"
      >
        <ErrorState
          title="Could not load reminders"
          message={s.loadError ?? 'Reminders schedule failed to load.'}
          details={s.loadErrorDetails ?? undefined}
          onRetry={() => void s.load(true)}
        />
      </div>
    );
  }

  const isWideTwoCol = containerWidth >= 680;
  const showForm = isWideTwoCol || formOpen;

  const renderSection = (
    title: string,
    items: ReminderItem[],
    tone: 'overdue' | 'normal' | 'done',
  ) =>
    items.length === 0 ? null : (
      <section
        className="space-y-1.5"
        data-testid={`reminders-group-${title.toLowerCase().replace(/[^a-z]/g, '')}`}
      >
        <h3
          className={cn(
            'px-1 text-xs font-semibold',
            tone === 'overdue' ? 'text-[var(--danger)]' : 'text-[var(--heading)]',
          )}
        >
          {title} ({items.length})
        </h3>
        <div className="divide-y divide-[var(--border)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]">
          {items.map((item) => (
            <ReminderRow
              key={item.id}
              item={item}
              tone={tone}
              nowTick={nowTick}
              onComplete={(id) => void s.completeReminder(id)}
              onReopen={(id) => void s.reopenReminder(id)}
              onSnooze={(id, opt) => void s.snoozeReminder(id, opt)}
              onEdit={(r) => {
                setEditingItem(r);
                setFormOpen(true);
              }}
              onDelete={(id) => void s.deleteReminder(id)}
              onRunAction={(id) => void s.runActionForReminder(id)}
            />
          ))}
        </div>
      </section>
    );

  return (
    <div
      ref={rootRef}
      className="h-full flex flex-col min-h-0 p-4 gap-3 overflow-hidden"
      data-testid="reminders-window-root"
    >
      <RemindersToolbarHeader
        nowTick={nowTick}
        filter={s.filter}
        viewMode={s.viewMode}
        weekStartDay={s.weekStartDay}
        permState={permState}
        isWideTwoCol={isWideTwoCol}
        onFilterChange={s.setFilter}
        onViewModeChange={s.setViewMode}
        onWeekStartChange={s.setWeekStartDay}
        onEnableAlerts={async () => {
          if ('Notification' in window) {
            setPermState(await window.Notification.requestPermission());
          }
        }}
        onToggleForm={() => {
          setEditingItem(null);
          setPrefillDateStr(null);
          setFormOpen((v) => !v);
        }}
      />

      <div
        className={cn(
          'flex-1 min-h-0 flex gap-4 overflow-hidden',
          isWideTwoCol ? 'flex-row' : 'flex-col',
        )}
      >
        <div
          ref={listScrollRef}
          onScroll={(e) => s.setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 min-w-0 min-h-0 overflow-y-auto pr-1 space-y-3"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!quickText.trim()) return;
              await s.addQuickReminder(quickText);
              setQuickText('');
            }}
            className="space-y-1"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Quick add reminder"
                data-testid="reminders-quick-input"
                placeholder='Quick add: "tomorrow 9am pay data bundle"'
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                className="flex-1 min-w-0 h-9 px-3 text-sm rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={!quickText.trim()}>
                Add
              </Button>
            </div>
            {parsedPreview && (
              <p className="text-[11px] text-[var(--text-muted)] px-1 tabular-nums">
                Scheduled: <strong>{format(parsedPreview.dueAt, 'EEE, MMM d · h:mm a')}</strong>
                {parsedPreview.ambiguityNote && (
                  <span className="ml-1.5 text-[var(--warn)]">({parsedPreview.ambiguityNote})</span>
                )}
                {parsedPreview.isPast && (
                  <span className="text-[var(--danger)] ml-1.5">
                    (in the past — fires immediately as missed)
                  </span>
                )}
              </p>
            )}
          </form>

          {s.saveError && (
            <div
              data-testid="reminders-save-error"
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--danger-soft)] text-xs text-[var(--danger)]"
            >
              <span>Save failed: {s.saveError}</span>
              <Button size="sm" variant="secondary" onClick={() => void s.evaluateNow(false)}>
                Retry
              </Button>
            </div>
          )}

          <RemindersMissedBanner
            items={missedBatchItems}
            onDismiss={s.dismissMissedBanner}
            onComplete={(id) => void s.completeReminder(id)}
            onSnooze15={(id) => void s.snoozeReminder(id, 15)}
            onRunAction={(id) => void s.runActionForReminder(id)}
          />

          {s.viewMode !== 'list' ? (
            <RemindersCalendarWorkspace
              viewMode={s.viewMode}
              reminders={filteredReminders}
              weekStartDay={s.weekStartDay}
              anchorMs={s.calendarAnchorMs}
              selectedDayKey={s.selectedDayKey}
              nowTick={nowTick}
              onAnchorChange={s.setCalendarAnchorMs}
              onSelectDay={s.setSelectedDayKey}
              onJumpToday={s.jumpToToday}
              onNewOnDay={(dayKey) => {
                setEditingItem(null);
                setPrefillDateStr(dayKey);
                setFormOpen(true);
              }}
              onComplete={(id) => void s.completeReminder(id)}
              onReopen={(id) => void s.reopenReminder(id)}
              onEdit={(r) => {
                setEditingItem(r);
                setPrefillDateStr(null);
                setFormOpen(true);
              }}
              onMoveToDate={s.moveReminderToDate}
            />
          ) : filteredReminders.length === 0 ? (
            <div
              className="flex-1 flex items-center justify-center py-8"
              data-testid="reminders-empty-state"
            >
              <EmptyState
                title={s.reminders.length === 0 ? 'All caught up' : 'No reminders match filter'}
                description={
                  s.reminders.length === 0
                    ? 'Type "tomorrow 9am pay data bundle" above or use the reminder panel.'
                    : 'Switch filter above to view all scheduled reminders.'
                }
                actionLabel={s.reminders.length === 0 ? 'New reminder' : 'Show all'}
                onAction={() => {
                  if (s.reminders.length === 0) {
                    setEditingItem(null);
                    setPrefillDateStr(null);
                    setFormOpen(true);
                  } else {
                    s.setFilter('all');
                  }
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {renderSection('Overdue / Missed', groups.overdue, 'overdue')}
              {renderSection('Today', groups.today, 'normal')}
              {renderSection('Tomorrow', groups.tomorrow, 'normal')}
              {renderSection('Later', groups.later, 'normal')}
              {renderSection('Completed', groups.completed, 'done')}
            </div>
          )}
        </div>

        {showForm && (
          <div className={cn(isWideTwoCol ? 'w-72 shrink-0 overflow-y-auto' : 'shrink-0')}>
            <ReminderFormPane
              key={`${editingItem?.id ?? 'new'}:${prefillDateStr ?? ''}`}
              initial={editingItem}
              defaultDateStr={prefillDateStr}
              onSubmit={async (values) => {
                if (editingItem) await s.updateReminder(editingItem.id, values);
                else await s.createReminder(values);
                setFormOpen(false);
                setEditingItem(null);
                setPrefillDateStr(null);
              }}
              onCancel={() => {
                setFormOpen(false);
                setEditingItem(null);
                setPrefillDateStr(null);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
