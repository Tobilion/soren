import React from 'react';
import { format } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { Button } from '@/ui/primitives';
import { CalendarDayPanel } from './CalendarDayPanel';
import { CalendarAgendaView, CalendarWeekView, OccurrenceChip } from './CalendarWeekAgenda';
import {
  bucketByDay,
  buildMonthGrid,
  formatCellAriaLabel,
  localDayKey,
  occurrencesInRange,
  rangeForAgenda,
  rangeForWeek,
  shiftMonth,
  type MonthCell,
  type WeekStartDay,
} from './logic';
import type { RemindersViewMode } from './remindersStore';

interface RemindersCalendarWorkspaceProps {
  viewMode: Exclude<RemindersViewMode, 'list'>;
  reminders: ReminderItem[];
  weekStartDay: WeekStartDay;
  anchorMs: number;
  selectedDayKey: string;
  nowTick: number;
  onAnchorChange: (ms: number) => void;
  onSelectDay: (dayKey: string) => void;
  onJumpToday: () => void;
  onNewOnDay: (dayKey: string) => void;
  onComplete: (id: string) => void;
  onReopen: (id: string) => void;
  onEdit: (item: ReminderItem) => void;
  onMoveToDate: (id: string, targetDayStartMs: number) => Promise<boolean>;
}

const WEEKDAY_SUN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function RemindersCalendarWorkspace(
  props: RemindersCalendarWorkspaceProps,
): React.ReactElement {
  const { viewMode, reminders, weekStartDay, anchorMs, selectedDayKey, nowTick } = props;
  const anchorDate = React.useMemo(() => new Date(anchorMs), [anchorMs]);
  const anchorYear = anchorDate.getFullYear();
  const anchorMonth = anchorDate.getMonth();
  const cellRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const [dragOverKey, setDragOverKey] = React.useState<string | null>(null);
  const [liveStatus, setLiveStatus] = React.useState('');

  const monthCells = React.useMemo(
    () => buildMonthGrid(anchorYear, anchorMonth, weekStartDay, nowTick),
    [anchorYear, anchorMonth, weekStartDay, nowTick],
  );
  const weekRange = React.useMemo(
    () => rangeForWeek(anchorMs, weekStartDay),
    [anchorMs, weekStartDay],
  );
  const agendaRange = React.useMemo(() => rangeForAgenda(nowTick, 30), [nowTick]);

  const { rangeStart, rangeEnd } = React.useMemo(() => {
    if (viewMode === 'month') {
      return {
        rangeStart: monthCells[0]!.dayStartMs,
        rangeEnd: monthCells[41]!.dayStartMs + 86_400_000 - 1,
      };
    }
    if (viewMode === 'week') return { rangeStart: weekRange.startMs, rangeEnd: weekRange.endMs };
    return { rangeStart: agendaRange.startMs, rangeEnd: agendaRange.endMs };
  }, [viewMode, monthCells, weekRange, agendaRange]);

  const { instances, hitCap } = React.useMemo(
    () => occurrencesInRange(reminders, rangeStart, rangeEnd, nowTick, 500),
    [reminders, rangeStart, rangeEnd, nowTick],
  );
  const byDay = React.useMemo(() => bucketByDay(instances), [instances]);
  const selectedOccurrences = byDay[selectedDayKey] ?? [];

  const selectAndAnnounce = (dayMs: number, countOverride?: number) => {
    const key = localDayKey(dayMs);
    props.onSelectDay(key);
    const count = countOverride ?? (byDay[key]?.length ?? 0);
    setLiveStatus(formatCellAriaLabel(dayMs, count));
  };

  const stepAnchor = (delta: number) => {
    if (viewMode === 'month') {
      const next = shiftMonth(anchorYear, anchorMonth, delta);
      const ms = new Date(next.year, next.monthZeroBased, 1, 0, 0, 0, 0).getTime();
      props.onAnchorChange(ms);
      setLiveStatus(`Showing ${format(ms, 'MMMM yyyy')}`);
    } else if (viewMode === 'week') {
      const ms = anchorMs + delta * 7 * 86_400_000;
      props.onAnchorChange(ms);
      setLiveStatus(`Showing week of ${format(ms, 'MMM d, yyyy')}`);
    }
  };

  const handleGridKeyDown = (e: React.KeyboardEvent, cell: MonthCell) => {
    let dayDelta = 0;
    let monthDelta = 0;
    if (e.key === 'ArrowRight') dayDelta = 1;
    else if (e.key === 'ArrowLeft') dayDelta = -1;
    else if (e.key === 'ArrowDown') dayDelta = 7;
    else if (e.key === 'ArrowUp') dayDelta = -7;
    else if (e.key === 'PageDown') monthDelta = 1;
    else if (e.key === 'PageUp') monthDelta = -1;
    else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      props.onJumpToday();
      const tKey = localDayKey(nowTick);
      requestAnimationFrame(() => cellRefs.current[tKey]?.focus());
      setLiveStatus(`Jumped to today, ${formatCellAriaLabel(nowTick, byDay[tKey]?.length ?? 0)}`);
      return;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectAndAnnounce(cell.dayStartMs);
      return;
    } else {
      return;
    }

    e.preventDefault();
    if (monthDelta !== 0) {
      const shifted = shiftMonth(anchorYear, anchorMonth, monthDelta);
      const nextDate = new Date(shifted.year, shifted.monthZeroBased, cell.dayOfMonth);
      const nextKey = localDayKey(nextDate.getTime());
      props.onAnchorChange(nextDate.getTime());
      props.onSelectDay(nextKey);
      setLiveStatus(`Showing ${format(nextDate.getTime(), 'MMMM yyyy')}`);
      requestAnimationFrame(() => cellRefs.current[nextKey]?.focus());
      return;
    }

    const d = new Date(cell.dayStartMs);
    const nextMs = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayDelta).getTime();
    const nextKey = localDayKey(nextMs);
    const nd = new Date(nextMs);
    if (nd.getMonth() !== anchorMonth || nd.getFullYear() !== anchorYear) {
      props.onAnchorChange(new Date(nd.getFullYear(), nd.getMonth(), 1).getTime());
    }
    selectAndAnnounce(nextMs);
    requestAnimationFrame(() => cellRefs.current[nextKey]?.focus());
  };

  const weekdayLabels = weekStartDay === 1 ? WEEKDAY_MON : WEEKDAY_SUN;
  const headingTitle =
    viewMode === 'month'
      ? format(anchorMs, 'MMMM yyyy')
      : viewMode === 'week'
        ? `Week of ${format(weekRange.startMs, 'MMM d, yyyy')}`
        : 'Next 30 days';

  const agendaDayKeys = React.useMemo(() => Object.keys(byDay).sort(), [byDay]);

  return (
    <div className="flex flex-col gap-3 min-h-0 flex-1" data-testid={`reminders-calendar-${viewMode}`}>
      <div className="sr-only" aria-live="polite" data-testid="reminders-calendar-live">
        {liveStatus}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {viewMode !== 'agenda' && (
            <>
              <Button size="sm" variant="secondary" aria-label="Previous" onClick={() => stepAnchor(-1)}>
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="secondary" aria-label="Next" onClick={() => stepAnchor(1)}>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </>
          )}
          <h3 className="font-serif-display text-base font-semibold text-[var(--heading)] ml-1">
            {headingTitle}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          {hitCap && (
            <span
              data-testid="reminders-calendar-cap"
              className="text-[11px] px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--warn-soft)] text-[var(--warn)]"
            >
              …more (showing first 500)
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            data-testid="reminders-today-btn"
            onClick={() => {
              props.onJumpToday();
              setLiveStatus(`Jumped to today, ${format(nowTick, 'EEEE d MMMM')}`);
            }}
          >
            Today
          </Button>
        </div>
      </div>

      {viewMode === 'month' && (
        <div
          role="grid"
          aria-label={`Calendar month ${headingTitle}`}
          className="border border-[var(--border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--surface)]"
        >
          <div role="row" className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-2)]">
            {weekdayLabels.map((lbl) => (
              <div
                key={lbl}
                role="columnheader"
                className="py-1.5 px-2 text-[11px] font-semibold text-[var(--text-muted)] text-center"
              >
                {lbl}
              </div>
            ))}
          </div>

          {[0, 1, 2, 3, 4, 5].map((rowIdx) => (
            <div key={rowIdx} role="row" className="grid grid-cols-7 divide-x divide-[var(--border)] border-b last:border-b-0 border-[var(--border)]">
              {monthCells.slice(rowIdx * 7, rowIdx * 7 + 7).map((cell) => {
                const dayOccs = byDay[cell.dateKey] ?? [];
                const isSelected = selectedDayKey === cell.dateKey;
                return (
                  <div
                    key={cell.dateKey}
                    ref={(el) => {
                      cellRefs.current[cell.dateKey] = el;
                    }}
                    role="gridcell"
                    tabIndex={isSelected ? 0 : -1}
                    aria-selected={isSelected}
                    aria-label={formatCellAriaLabel(cell.dayStartMs, dayOccs.length)}
                    data-testid={`calendar-cell-${cell.dateKey}`}
                    onClick={() => selectAndAnnounce(cell.dayStartMs, dayOccs.length)}
                    onKeyDown={(e) => handleGridKeyDown(e, cell)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverKey !== cell.dateKey) setDragOverKey(cell.dateKey);
                    }}
                    onDragLeave={() => {
                      if (dragOverKey === cell.dateKey) setDragOverKey(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverKey(null);
                      const id = e.dataTransfer.getData('text/soren-reminder-id');
                      if (id) {
                        void props.onMoveToDate(id, cell.dayStartMs);
                        selectAndAnnounce(cell.dayStartMs);
                      }
                    }}
                    className={cn(
                      'min-h-[54px] p-1 flex flex-col gap-0.5 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors',
                      !cell.inCurrentMonth && 'opacity-45 bg-[var(--surface-2)]/30',
                      isSelected && 'bg-[var(--accent-soft)]/55',
                      cell.isToday && 'ring-1 ring-inset ring-[var(--accent)]',
                      dragOverKey === cell.dateKey && 'bg-[var(--accent-soft)]',
                    )}
                  >
                    <div className="flex items-center justify-between px-1">
                      <span
                        className={cn(
                          'text-[11px] font-medium tabular-nums',
                          cell.isToday ? 'text-[var(--accent)] font-bold' : 'text-[var(--heading)]',
                        )}
                      >
                        {cell.dayOfMonth}
                      </span>
                    </div>
                    {dayOccs.slice(0, 2).map((occ) => (
                      <OccurrenceChip
                        key={occ.occurrenceKey}
                        occ={occ}
                        compact
                        onSelectItem={() => selectAndAnnounce(cell.dayStartMs, dayOccs.length)}
                        onDragStart={(e) =>
                          e.dataTransfer.setData('text/soren-reminder-id', occ.reminder.id)
                        }
                      />
                    ))}
                    {dayOccs.length > 2 && (
                      <span className="text-[10px] text-[var(--accent)] font-medium px-1">
                        +{dayOccs.length - 2} more
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {viewMode === 'week' && (
        <CalendarWeekView
          headingTitle={headingTitle}
          days={weekRange.days}
          byDay={byDay}
          selectedDayKey={selectedDayKey}
          onSelectDayMs={selectAndAnnounce}
          onDropReminder={(id, dayMs) => void props.onMoveToDate(id, dayMs)}
        />
      )}

      {viewMode === 'agenda' && (
        <CalendarAgendaView
          agendaDayKeys={agendaDayKeys}
          byDay={byDay}
          onSelectDayMs={selectAndAnnounce}
        />
      )}

      <CalendarDayPanel
        selectedDayKey={selectedDayKey}
        occurrences={selectedOccurrences}
        onNewOnDay={props.onNewOnDay}
        onComplete={props.onComplete}
        onReopen={props.onReopen}
        onEdit={props.onEdit}
        onMoveToDate={props.onMoveToDate}
      />
    </div>
  );
}
