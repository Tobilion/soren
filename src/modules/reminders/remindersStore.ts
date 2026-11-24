import { create } from 'zustand';
import { nowMs } from '@/core/clock';
import { executeReminderAction } from '@/core/scheduler/dispatchReminder';
import {
  completeReminderItem,
  computeNextTickDelayMs,
  evaluateRemindersTick,
  snoozeReminderItem,
} from '@/core/scheduler/scheduler';
import { searchIndex } from '@/core/search/searchIndex';
import { getServices } from '@/services';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import { pushToast } from '@/ui/primitives';
import {
  formatReminderDueLabel,
  localDayKey,
  moveToDay,
  parseWhenInput,
  type WeekStartDay,
} from './logic';
import {
  applyReminderPatch,
  buildCreatedReminderItem,
  buildRemindersSearchProvider,
  claimAndDispatchReminders,
  createRemindersRuntimeSubscriptions,
  persistRemindersUi,
  REMINDERS_UI_KEY,
  type RemindersFilter,
  type RemindersLoadState,
  type RemindersStore,
  type RemindersViewMode,
} from './remindersSyncHelpers';

export type { RemindersFilter, RemindersLoadState, RemindersViewMode };

let activeTimeout: ReturnType<typeof setTimeout> | null = null;
let runtimeUnsub: (() => void) | null = null;
let schedulerRefs = 0;

function clearScheduledTimer(): void {
  if (activeTimeout) {
    clearTimeout(activeTimeout);
    activeTimeout = null;
  }
}

export const useRemindersStore = create<RemindersStore>((set, get) => {
  const persistUi = () => {
    const s = get();
    persistRemindersUi({
      filter: s.filter,
      viewMode: s.viewMode,
      weekStartDay: s.weekStartDay,
      scrollTop: s.scrollTop,
    });
  };

  const persist = async (next: ReminderItem[]): Promise<boolean> => {
    const res = await getServices().reminders.saveAll({ version: 1, reminders: next });
    if (!res.ok) {
      set({ saveError: res.error.message });
      pushToast({
        title: 'Could not save reminders',
        description: res.error.message,
        tone: 'danger',
        source: 'reminders',
      });
      return false;
    }
    set({ saveError: null });
    get().syncSearchProvider();
    return true;
  };

  const scheduleNextTick = () => {
    clearScheduledTimer();
    if (schedulerRefs <= 0) return;
    const delay = computeNextTickDelayMs(get().reminders, nowMs(), 15_000);
    activeTimeout = setTimeout(() => {
      activeTimeout = null;
      void get()
        .evaluateNow(true)
        .then(() => scheduleNextTick());
    }, delay);
  };

  const initNow = nowMs();

  return {
    reminders: [],
    missedBatchIds: [],
    filter: 'all',
    viewMode: 'list',
    weekStartDay: 1,
    calendarAnchorMs: initNow,
    selectedDayKey: localDayKey(initNow),
    scrollTop: 0,
    loadState: 'idle',
    loadError: null,
    loadErrorDetails: null,
    saveError: null,

    syncSearchProvider: () => {
      searchIndex.registerProvider(buildRemindersSearchProvider(() => get().reminders));
    },

    setFilter: (filter) => {
      set({ filter });
      persistUi();
    },

    setViewMode: (viewMode) => {
      set({ viewMode });
      persistUi();
    },

    setWeekStartDay: (weekStartDay) => {
      set({ weekStartDay });
      persistUi();
    },

    setCalendarAnchorMs: (calendarAnchorMs) => set({ calendarAnchorMs }),

    setSelectedDayKey: (selectedDayKey) => set({ selectedDayKey }),

    jumpToToday: () => {
      const n = nowMs();
      set({ calendarAnchorMs: n, selectedDayKey: localDayKey(n) });
    },

    setScrollTop: (scrollTop) => {
      set({ scrollTop });
      persistUi();
    },

    load: async (force = false) => {
      if (!force && get().loadState === 'loading') return;
      set({ loadState: 'loading', loadError: null, loadErrorDetails: null });

      const [res, uiRes] = await Promise.all([
        getServices().reminders.loadAll(),
        get().loadState === 'idle'
          ? getServices().storage.get<{
              filter?: RemindersFilter;
              viewMode?: RemindersViewMode;
              weekStartDay?: WeekStartDay;
              scrollTop?: number;
            }>(REMINDERS_UI_KEY)
          : Promise.resolve(null),
      ]);

      if (!res.ok) {
        set({
          loadState: 'error',
          loadError: res.error.message,
          loadErrorDetails: res.error.details ?? res.error.code,
        });
        return;
      }

      const tick = evaluateRemindersTick(res.value.reminders, nowMs());
      const finalReminders = tick.changed ? tick.updatedReminders : res.value.reminders;
      const missedBatch = finalReminders
        .filter((r) => r.completedAt === null && r.missed)
        .map((r) => r.id);
      const uiVal = uiRes && uiRes.ok && uiRes.value ? uiRes.value : {};

      set({
        reminders: finalReminders,
        missedBatchIds: missedBatch,
        filter: uiVal.filter ?? get().filter,
        viewMode: uiVal.viewMode ?? get().viewMode,
        weekStartDay: uiVal.weekStartDay === 0 || uiVal.weekStartDay === 1 ? uiVal.weekStartDay : get().weekStartDay,
        scrollTop: typeof uiVal.scrollTop === 'number' ? uiVal.scrollTop : get().scrollTop,
        loadState: 'ready',
        loadError: null,
        loadErrorDetails: null,
        saveError: null,
      });

      if (tick.changed) await persist(finalReminders);
      else get().syncSearchProvider();

      if (tick.dueItems.length > 0) claimAndDispatchReminders(tick.dueItems, false);
      scheduleNextTick();
    },

    evaluateNow: async (triggerActionsForMissed = true) => {
      if (get().loadState !== 'ready') return;
      const tick = evaluateRemindersTick(get().reminders, nowMs());
      if (!tick.changed) return;

      const missedBatch = Array.from(
        new Set([...get().missedBatchIds, ...tick.missedItems.map((m) => m.id)]),
      );
      set({ reminders: tick.updatedReminders, missedBatchIds: missedBatch });
      await persist(tick.updatedReminders);
      claimAndDispatchReminders(tick.dueItems, triggerActionsForMissed);
      scheduleNextTick();
    },

    addQuickReminder: async (rawText) => {
      const clean = rawText.trim();
      if (!clean) return null;
      const parsed = parseWhenInput(clean, nowMs());
      return get().createReminder({
        title: parsed.title,
        dueAt: parsed.dueAt,
        repeat: parsed.repeat,
        priority: 'medium',
        notifyBrowser: true,
        action: { type: 'none' },
      });
    },

    createReminder: async (input) => {
      const currentNow = nowMs();
      const item = buildCreatedReminderItem(input, currentNow);
      const next = [item, ...get().reminders];
      set({ reminders: next });
      await persist(next);
      await get().evaluateNow(true);
      scheduleNextTick();
      return item;
    },

    updateReminder: async (id, patch) => {
      const currentNow = nowMs();
      const next = get().reminders.map((r) =>
        r.id === id ? applyReminderPatch(r, patch, currentNow) : r,
      );
      set({ reminders: next });
      await persist(next);
      await get().evaluateNow(true);
      scheduleNextTick();
    },

    moveReminderToDate: async (id, targetDayStartMs) => {
      const prev = get().reminders.find((r) => r.id === id);
      if (!prev) return false;
      const currentNow = nowMs();
      const moved = moveToDay(prev, targetDayStartMs, currentNow);
      if (!moved) {
        pushToast({
          title: 'Cannot reschedule repeating reminder by drag',
          description: 'Edit repeating rules in the reminder form.',
          tone: 'info',
          source: 'reminders',
        });
        return false;
      }
      const next = get().reminders.map((r) => (r.id === id ? moved : r));
      set({ reminders: next });
      await persist(next);
      pushToast({
        title: `Moved "${prev.title}"`,
        description: `Rescheduled to ${formatReminderDueLabel(moved, currentNow)}`,
        tone: 'ok',
        source: 'reminders',
        actionLabel: 'Undo',
        onAction: () => void get().restoreSnapshotItem(prev),
      });
      await get().evaluateNow(true);
      scheduleNextTick();
      return true;
    },

    completeReminder: async (id) => {
      const prev = get().reminders.find((r) => r.id === id);
      if (!prev) return;
      const currentNow = nowMs();
      let rescheduledMsg: string | null = null;
      const next = get().reminders.map((r) => {
        if (r.id !== id) return r;
        const res = completeReminderItem(r, currentNow);
        if (res.rescheduledNextAt !== null) {
          rescheduledMsg = formatReminderDueLabel(res.updated, currentNow);
        }
        return res.updated;
      });
      set({
        reminders: next,
        missedBatchIds: get().missedBatchIds.filter((mid) => mid !== id),
      });
      await persist(next);
      pushToast({
        title: `Completed "${prev.title}"`,
        description: rescheduledMsg ? `Next cycle: ${rescheduledMsg}` : undefined,
        tone: 'ok',
        source: 'reminders',
        actionLabel: 'Undo',
        onAction: () => void get().restoreSnapshotItem(prev),
      });
      scheduleNextTick();
    },

    reopenReminder: async (id) => {
      const currentNow = nowMs();
      const next = get().reminders.map((r) =>
        r.id === id ? { ...r, completedAt: null, updatedAt: currentNow } : r,
      );
      set({ reminders: next });
      await persist(next);
      scheduleNextTick();
    },

    snoozeReminder: async (id, option) => {
      const currentNow = nowMs();
      const next = get().reminders.map((r) =>
        r.id === id ? snoozeReminderItem(r, option, currentNow) : r,
      );
      set({
        reminders: next,
        missedBatchIds: get().missedBatchIds.filter((mid) => mid !== id),
      });
      await persist(next);
      pushToast({
        title:
          option === 'tomorrow' ? 'Snoozed until tomorrow 9:00 AM' : `Snoozed for ${option} min`,
        tone: 'info',
        source: 'reminders',
      });
      scheduleNextTick();
    },

    deleteReminder: async (id) => {
      const prev = get().reminders.find((r) => r.id === id);
      const next = get().reminders.filter((r) => r.id !== id);
      set({
        reminders: next,
        missedBatchIds: get().missedBatchIds.filter((mid) => mid !== id),
      });
      await persist(next);
      if (prev) {
        pushToast({
          title: `Deleted "${prev.title}"`,
          tone: 'info',
          source: 'reminders',
          actionLabel: 'Undo',
          onAction: () => void get().restoreSnapshotItem(prev),
        });
      }
      scheduleNextTick();
    },

    restoreSnapshotItem: async (snapshot) => {
      const current = get().reminders;
      const next = current.some((r) => r.id === snapshot.id)
        ? current.map((r) => (r.id === snapshot.id ? snapshot : r))
        : [snapshot, ...current];
      set({
        reminders: next,
        missedBatchIds: snapshot.missed
          ? Array.from(new Set([...get().missedBatchIds, snapshot.id]))
          : get().missedBatchIds,
      });
      await persist(next);
      scheduleNextTick();
    },

    runActionForReminder: async (id) => {
      const item = get().reminders.find((r) => r.id === id);
      if (item) await executeReminderAction(item.action);
    },

    dismissMissedBanner: () => set({ missedBatchIds: [] }),

    startScheduler: () => {
      schedulerRefs += 1;
      if (get().loadState === 'idle') void get().load();
      else scheduleNextTick();

      if (!runtimeUnsub) {
        runtimeUnsub = createRemindersRuntimeSubscriptions({
          onClockOrResume: () => {
            void get()
              .evaluateNow(true)
              .then(() => scheduleNextTick());
          },
          onExternalStorageChange: () => {
            void get().load(true);
          },
        });
      }

      return () => {
        schedulerRefs = Math.max(0, schedulerRefs - 1);
        if (schedulerRefs === 0) {
          clearScheduledTimer();
          runtimeUnsub?.();
          runtimeUnsub = null;
        }
      };
    },
  };
});
