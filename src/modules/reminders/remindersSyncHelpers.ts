import type { SearchProvider } from '@/contract';
import {
  REMINDER_ACTION_CHANNEL,
  REMINDER_SNOOZED_CHANNEL,
  type ReminderActionEvent,
} from '@/contract/reminderAction';
import { nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import type { SnoozeOption } from '@/core/scheduler/scheduler';
import { getServices } from '@/services';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type {
  ReminderAction,
  ReminderItem,
  ReminderPriority,
  ReminderRepeatRule,
} from '@/services/reminders/reminders.types';
import { formatReminderDueLabel, type WeekStartDay } from './logic';

export const REMINDERS_UI_KEY = 'reminders.ui.v1';

export type RemindersLoadState = 'idle' | 'loading' | 'ready' | 'error';
export type RemindersFilter = 'all' | 'active' | 'high' | 'repeating';
export type RemindersViewMode = 'list' | 'month' | 'week' | 'agenda';

export interface CreateReminderPayload {
  title: string;
  dueAt: number;
  repeat: ReminderRepeatRule;
  priority: ReminderPriority;
  notifyBrowser: boolean;
  action: ReminderAction;
}

export interface RemindersStore {
  reminders: ReminderItem[];
  missedBatchIds: string[];
  filter: RemindersFilter;
  viewMode: RemindersViewMode;
  weekStartDay: WeekStartDay;
  calendarAnchorMs: number;
  selectedDayKey: string;
  scrollTop: number;
  loadState: RemindersLoadState;
  loadError: string | null;
  loadErrorDetails: string | null;
  saveError: string | null;
  load: (force?: boolean) => Promise<void>;
  evaluateNow: () => Promise<void>;
  setFilter: (filter: RemindersFilter) => void;
  setViewMode: (mode: RemindersViewMode) => void;
  setWeekStartDay: (day: WeekStartDay) => void;
  setCalendarAnchorMs: (ms: number) => void;
  setSelectedDayKey: (dayKey: string) => void;
  jumpToToday: () => void;
  setScrollTop: (y: number) => void;
  addQuickReminder: (rawText: string) => Promise<ReminderItem | null>;
  createReminder: (input: CreateReminderPayload) => Promise<ReminderItem>;
  updateReminder: (id: string, patch: Partial<CreateReminderPayload>) => Promise<void>;
  moveReminderToDate: (id: string, targetDayStartMs: number) => Promise<boolean>;
  completeReminder: (id: string) => Promise<void>;
  reopenReminder: (id: string) => Promise<void>;
  snoozeReminder: (id: string, option: SnoozeOption) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  restoreSnapshotItem: (snapshot: ReminderItem) => Promise<void>;
  runActionForReminder: (id: string) => Promise<void>;
  dismissMissedBanner: () => void;
  startScheduler: () => () => void;
  syncSearchProvider: () => void;
}

export function buildRemindersSearchProvider(getReminders: () => ReminderItem[]): SearchProvider {
  return {
    id: 'reminders-live',
    group: 'reminder',
    async *index() {
      const currentNow = nowMs();
      for (const item of getReminders()) {
        if (item.completedAt !== null) continue;
        yield {
          id: `live-rem-${item.id}`,
          group: 'reminder',
          title: item.title,
          subtitle: formatReminderDueLabel(item, currentNow),
          keywords: ['reminder', 'due', item.priority],
          meta: item.missed ? 'due:missed' : 'due:scheduled',
          icon: 'reminders',
          onOpen: () => {
            eventBus.emit('window.open', { appId: 'reminders' });
            eventBus.emit('reminders.openReminder', { reminderId: item.id });
          },
        };
      }
    },
  };
}

export function createRemindersRuntimeSubscriptions(opts: {
  onClockOrResume: () => void;
  onReminderAction: (item: ReminderItem) => void;
  onReminderSnoozed: (item: ReminderItem) => void;
}): () => void {
  let prevOffset = useMockControlsStore.getState().clockOffsetMs;
  const unsubMock = useMockControlsStore.subscribe((state) => {
    if (state.clockOffsetMs !== prevOffset) {
      prevOffset = state.clockOffsetMs;
      opts.onClockOrResume();
    }
  });

  // Main delivers fired reminders (and their actions) over IPC; the renderer never
  // fires its own notifications (Phase 6e, items 2-3).
  const unsubAction =
    typeof window !== 'undefined' && window.soren
      ? window.soren.on<ReminderActionEvent>(REMINDER_ACTION_CHANNEL, (event) => {
          opts.onReminderAction(event.item);
        })
      : () => {};

  const unsubSnoozed =
    typeof window !== 'undefined' && window.soren
      ? window.soren.on<ReminderActionEvent>(REMINDER_SNOOZED_CHANNEL, (event) => {
          opts.onReminderSnoozed(event.item);
        })
      : () => {};

  const onVisChange = () => {
    if (typeof document !== 'undefined' && !document.hidden) opts.onClockOrResume();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisChange);
  }

  return () => {
    unsubMock();
    unsubAction();
    unsubSnoozed();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisChange);
    }
  };
}

export function persistRemindersUi(state: {
  filter: RemindersFilter;
  viewMode: RemindersViewMode;
  weekStartDay: WeekStartDay;
  scrollTop: number;
}): void {
  void getServices().storage.set(REMINDERS_UI_KEY, state);
}

export function buildCreatedReminderItem(
  input: CreateReminderPayload,
  currentNow: number,
): ReminderItem {
  return {
    id: `rem-${currentNow}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim() || 'Untitled reminder',
    dueAt: input.dueAt,
    repeat: input.repeat,
    priority: input.priority,
    completedAt: null,
    snoozedUntil: null,
    firedAt: null,
    lastOccurrenceAt: null,
    missed: input.dueAt < currentNow - 1_500,
    notifyBrowser: input.notifyBrowser,
    action: input.action,
    createdAt: currentNow,
    updatedAt: currentNow,
  };
}

export function applyReminderPatch(
  r: ReminderItem,
  patch: Partial<CreateReminderPayload>,
  currentNow: number,
): ReminderItem {
  const nextDue = patch.dueAt ?? r.dueAt;
  return {
    ...r,
    ...patch,
    snoozedUntil: patch.dueAt !== undefined ? null : r.snoozedUntil,
    lastOccurrenceAt: patch.dueAt !== undefined ? null : r.lastOccurrenceAt,
    missed: patch.dueAt !== undefined ? nextDue < currentNow - 1_500 : r.missed,
    updatedAt: currentNow,
  };
}


