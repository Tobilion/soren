import { create } from 'zustand';
import { z } from 'zod';
import { nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import { STORAGE_KEYS } from '@/core/storage';
import { getServices } from '@/services';
import { pushToast } from '@/ui/primitives';

export const CountdownTimerSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  durationMs: z.number().min(1000),
  endAt: z.number().nullable(), // timestamp when active & running
  remainingMsWhenPaused: z.number().min(0),
  running: z.boolean(),
  ringing: z.boolean().default(false),
});
export type CountdownTimerItem = z.infer<typeof CountdownTimerSchema>;

export const TimersPayloadSchema = z.object({
  version: z.literal(1),
  timers: z.array(CountdownTimerSchema).max(10),
});

let chimeStopTimer: ReturnType<typeof setTimeout> | null = null;
let chimePulseTimer: ReturnType<typeof setInterval> | null = null;

function playSynthesizedChimePulse(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 550);
  } catch {
    // Graceful no-op in headless/restricted audio environments
  }
}

export function stopAlarmChime(): void {
  if (chimeStopTimer) {
    clearTimeout(chimeStopTimer);
    chimeStopTimer = null;
  }
  if (chimePulseTimer) {
    clearInterval(chimePulseTimer);
    chimePulseTimer = null;
  }
}

function startAlarmChime(onAutoSilence: () => void): void {
  stopAlarmChime();
  playSynthesizedChimePulse();
  chimePulseTimer = setInterval(playSynthesizedChimePulse, 2000);
  chimeStopTimer = setTimeout(() => {
    stopAlarmChime();
    onAutoSilence();
  }, 30_000);
}

interface TimersRuntimeStore {
  timers: CountdownTimerItem[];
  stopwatch: { running: boolean; startedAt: number | null; accumulatedMs: number; lapsMs: number[] };
  hydrated: boolean;
  schedulerActive: boolean;

  hydrate: () => Promise<void>;
  startScheduler: () => () => void;
  evaluateAlarms: (now?: number) => CountdownTimerItem[];
  createTimer: (label: string, minutes: number) => CountdownTimerItem | null;
  startTimer: (id: string) => void;
  pauseTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  dismissAlarm: (id: string) => void;
  deleteTimer: (id: string) => void;

  startStopwatch: () => void;
  pauseStopwatch: () => void;
  lapStopwatch: () => void;
  resetStopwatch: () => void;
}

let nextAlarmTimeout: ReturnType<typeof setTimeout> | null = null;

function clearScheduledAlarmJob(): void {
  if (nextAlarmTimeout) {
    clearTimeout(nextAlarmTimeout);
    nextAlarmTimeout = null;
  }
}

export const useTimersRuntime = create<TimersRuntimeStore>((set, get) => {
  const persist = (timers: CountdownTimerItem[]) => {
    void getServices().storage.set(STORAGE_KEYS.TIMERS, { version: 1, timers });
  };

  const scheduleNextJob = () => {
    clearScheduledAlarmJob();
    if (!get().schedulerActive) return;
    const now = nowMs();
    let earliest = Infinity;
    for (const t of get().timers) {
      if (t.running && t.endAt !== null) {
        earliest = Math.min(earliest, Math.max(0, t.endAt - now));
      }
    }
    if (!Number.isFinite(earliest)) return;
    nextAlarmTimeout = setTimeout(() => {
      nextAlarmTimeout = null;
      get().evaluateAlarms(nowMs());
      scheduleNextJob();
    }, earliest);
  };

  return {
    timers: [
      {
        id: 'tmr-default-1',
        label: 'Reading Sprint',
        durationMs: 15 * 60_000,
        endAt: null,
        remainingMsWhenPaused: 15 * 60_000,
        running: false,
        ringing: false,
      },
    ],
    stopwatch: { running: false, startedAt: null, accumulatedMs: 0, lapsMs: [] },
    hydrated: false,
    schedulerActive: false,

    hydrate: async () => {
      const res = await getServices().storage.get<unknown>(STORAGE_KEYS.TIMERS);
      if (res.ok && res.value !== null) {
        const parsed = TimersPayloadSchema.safeParse(res.value);
        if (parsed.success && parsed.data.timers.length > 0) {
          set({ timers: parsed.data.timers, hydrated: true });
          get().evaluateAlarms(nowMs());
          scheduleNextJob();
          return;
        }
      }
      set({ hydrated: true });
    },

    startScheduler: () => {
      set({ schedulerActive: true });
      get().evaluateAlarms(nowMs());
      scheduleNextJob();
      return () => {
        set({ schedulerActive: false });
        clearScheduledAlarmJob();
        stopAlarmChime();
      };
    },

    evaluateAlarms: (now = nowMs()) => {
      const fired: CountdownTimerItem[] = [];
      const next = get().timers.map((t) => {
        if (t.running && t.endAt !== null && t.endAt <= now) {
          const updated: CountdownTimerItem = {
            ...t,
            running: false,
            endAt: null,
            remainingMsWhenPaused: 0,
            ringing: true,
          };
          fired.push(updated);
          return updated;
        }
        return t;
      });
      if (fired.length > 0) {
        set({ timers: next });
        persist(next);
        for (const t of fired) {
          eventBus.emit('timer.alarm', { timerId: t.id, label: t.label });
          pushToast({
            title: `Timer finished: ${t.label}`,
            description: 'Alarm will chime for 30s or until dismissed.',
            tone: 'warn',
            priority: 'alarm',
            actionLabel: 'Dismiss',
            onAction: () => get().dismissAlarm(t.id),
            source: 'timer',
          });
          startAlarmChime(() => get().dismissAlarm(t.id));
        }
      }
      return fired;
    },

    createTimer: (label, minutes) => {
      if (get().timers.length >= 10) return null;
      const ms = Math.max(1000, Math.round(minutes * 60_000));
      const item: CountdownTimerItem = {
        id: `tmr-${nowMs()}-${Math.random().toString(36).slice(2, 6)}`,
        label: label.trim() || `Timer ${get().timers.length + 1}`,
        durationMs: ms,
        endAt: null,
        remainingMsWhenPaused: ms,
        running: false,
        ringing: false,
      };
      const next = [...get().timers, item];
      set({ timers: next });
      persist(next);
      return item;
    },

    startTimer: (id) => {
      const now = nowMs();
      const next = get().timers.map((t) => {
        if (t.id !== id) return t;
        const rem = t.remainingMsWhenPaused > 0 ? t.remainingMsWhenPaused : t.durationMs;
        return { ...t, running: true, ringing: false, endAt: now + rem, remainingMsWhenPaused: rem };
      });
      set({ timers: next });
      persist(next);
      scheduleNextJob();
    },

    pauseTimer: (id) => {
      const now = nowMs();
      const next = get().timers.map((t) => {
        if (t.id !== id || !t.running || t.endAt === null) return t;
        const rem = Math.max(0, t.endAt - now);
        return { ...t, running: false, endAt: null, remainingMsWhenPaused: rem };
      });
      set({ timers: next });
      persist(next);
      scheduleNextJob();
    },

    resetTimer: (id) => {
      stopAlarmChime();
      const next = get().timers.map((t) =>
        t.id === id
          ? { ...t, running: false, ringing: false, endAt: null, remainingMsWhenPaused: t.durationMs }
          : t,
      );
      set({ timers: next });
      persist(next);
      scheduleNextJob();
    },

    dismissAlarm: (id) => {
      stopAlarmChime();
      const next = get().timers.map((t) =>
        t.id === id ? { ...t, ringing: false, remainingMsWhenPaused: t.durationMs } : t,
      );
      set({ timers: next });
      persist(next);
    },

    deleteTimer: (id) => {
      const next = get().timers.filter((t) => t.id !== id);
      set({ timers: next });
      persist(next);
      scheduleNextJob();
    },

    startStopwatch: () =>
      set((s) =>
        s.stopwatch.running
          ? s
          : { stopwatch: { ...s.stopwatch, running: true, startedAt: nowMs() } },
      ),

    pauseStopwatch: () =>
      set((s) => {
        if (!s.stopwatch.running || s.stopwatch.startedAt === null) return s;
        const delta = Math.max(0, nowMs() - s.stopwatch.startedAt);
        return {
          stopwatch: {
            ...s.stopwatch,
            running: false,
            startedAt: null,
            accumulatedMs: s.stopwatch.accumulatedMs + delta,
          },
        };
      }),

    lapStopwatch: () =>
      set((s) => {
        const extra =
          s.stopwatch.running && s.stopwatch.startedAt !== null
            ? Math.max(0, nowMs() - s.stopwatch.startedAt)
            : 0;
        const total = s.stopwatch.accumulatedMs + extra;
        return { stopwatch: { ...s.stopwatch, lapsMs: [total, ...s.stopwatch.lapsMs] } };
      }),

    resetStopwatch: () =>
      set({ stopwatch: { running: false, startedAt: null, accumulatedMs: 0, lapsMs: [] } }),
  };
});
