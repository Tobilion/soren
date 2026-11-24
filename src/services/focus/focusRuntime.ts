import { create } from 'zustand';
import { nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import { registerFocusMinutesProvider } from '@/core/study/studyStatsProvider';
import { getServices } from '@/services';
import { pushToast } from '@/ui/primitives';
import { createDefaultFocusSettings } from './focus.mock';
import type {
  ActiveFocusSession,
  FocusLinkedRef,
  FocusSession,
  FocusSettings,
  FocusSnapshot,
} from './focus.types';
import { aggregateDailyFocusMinutes, evaluateActiveSessionRecovery } from './focusMath';

export interface StartFocusInput {
  label: string;
  kind?: 'free' | 'pomodoro' | 'study';
  linkedRef?: FocusLinkedRef;
  plannedMs?: number;
  forceSwitch?: boolean;
}

interface RecoveryPromptState {
  active: ActiveFocusSession;
  cappedMinutes: number;
  effectiveEndAt: number;
}

interface FocusRuntimeStore {
  active: ActiveFocusSession | null;
  sessions: FocusSession[];
  recentLabels: string[];
  settings: FocusSettings;
  loadState: 'idle' | 'loading' | 'ready' | 'error';
  loadError: string | null;
  recoveryPrompt: RecoveryPromptState | null;
  pendingSwitch: StartFocusInput | null;
  focusScreenOpen: boolean;

  load: (force?: boolean) => Promise<void>;
  startSession: (input: StartFocusInput) => boolean;
  confirmSwitchSession: () => void;
  cancelSwitchSession: () => void;
  pauseSession: () => void;
  resumeSession: () => void;
  completeSession: () => FocusSession | null;
  discardActiveSession: () => void;
  resolveRecovery: (keep: boolean) => void;
  deleteSession: (sessionId: string) => void;
  updateSessionLabel: (sessionId: string, label: string) => void;
  updateSettings: (patch: Partial<FocusSettings>) => void;
  setFocusScreenOpen: (open: boolean) => void;
}

let plannedTimeout: ReturnType<typeof setTimeout> | null = null;

function clearPlannedTimeout(): void {
  if (plannedTimeout) {
    clearTimeout(plannedTimeout);
    plannedTimeout = null;
  }
}

export const useFocusRuntime = create<FocusRuntimeStore>((set, get) => {
  const persist = async () => {
    const s = get();
    const snap: FocusSnapshot = {
      version: 1,
      active: s.active,
      sessions: s.sessions,
      recentLabels: s.recentLabels,
      settings: s.settings,
    };
    const res = await getServices().focus.saveAll(snap);
    if (!res.ok) {
      pushToast({ title: 'Focus save failed', description: res.error.message, tone: 'danger' });
    }
  };

  const schedulePlannedAlarm = (active: ActiveFocusSession | null) => {
    clearPlannedTimeout();
    if (!active || active.pausedAt !== null || !active.plannedMs) return;
    const elapsed = Math.max(0, nowMs() - active.startedAt - active.pausedMs);
    const remaining = active.plannedMs - elapsed;
    if (remaining <= 0) return;
    plannedTimeout = setTimeout(() => {
      plannedTimeout = null;
      const cur = get().active;
      if (cur && cur.id === active.id && cur.pausedAt === null) {
        pushToast({
          title: `Focus complete: ${cur.label}`,
          description: `${Math.round((cur.plannedMs ?? 0) / 60_000)}m session target reached.`,
          tone: 'ok',
          priority: 'alarm',
          source: 'focus',
        });
      }
    }, remaining);
  };

  const syncStudyStatsSeam = () => {
    registerFocusMinutesProvider(() =>
      aggregateDailyFocusMinutes(get().sessions, get().active, nowMs()),
    );
  };

  return {
    active: null,
    sessions: [],
    recentLabels: ['CSC 301 Trees & Graphs', 'Deep Work', 'System Design Notes'],
    settings: createDefaultFocusSettings(),
    loadState: 'idle',
    loadError: null,
    recoveryPrompt: null,
    pendingSwitch: null,
    focusScreenOpen: false,

    load: async (force = false) => {
      if (!force && get().loadState === 'loading') return;
      set({ loadState: 'loading', loadError: null });
      const res = await getServices().focus.loadAll();
      if (!res.ok) {
        set({ loadState: 'error', loadError: res.error.message });
        return;
      }

      const now = nowMs();
      const loadedActive = res.value.active;
      let recoveryPrompt: RecoveryPromptState | null = null;
      if (loadedActive) {
        const check = evaluateActiveSessionRecovery(loadedActive, now);
        if (check.needsPrompt) {
          recoveryPrompt = {
            active: loadedActive,
            cappedMinutes: check.cappedMinutes,
            effectiveEndAt: check.effectiveEndAt,
          };
        }
      }

      set({
        active: loadedActive,
        sessions: res.value.sessions,
        recentLabels: res.value.recentLabels,
        settings: res.value.settings ?? createDefaultFocusSettings(),
        recoveryPrompt,
        loadState: 'ready',
        loadError: null,
      });
      syncStudyStatsSeam();
      if (loadedActive && !recoveryPrompt) {
        schedulePlannedAlarm(loadedActive);
      }
    },

    startSession: (input) => {
      const s = get();
      if (s.active && !input.forceSwitch) {
        set({ pendingSwitch: input });
        return false;
      }

      if (s.active && input.forceSwitch) {
        get().completeSession();
      }

      const now = nowMs();
      const label = input.label.trim() || 'Focus Session';
      const active: ActiveFocusSession = {
        id: `foc-act-${now}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        kind: input.kind ?? 'free',
        linkedRef: input.linkedRef,
        startedAt: now,
        pausedMs: 0,
        pausedAt: null,
        plannedMs: input.plannedMs,
        lastHeartbeatAt: now,
      };
      const recentLabels = [label, ...s.recentLabels.filter((l) => l !== label)].slice(0, 12);

      set({ active, recentLabels, pendingSwitch: null, recoveryPrompt: null });
      schedulePlannedAlarm(active);
      syncStudyStatsSeam();
      eventBus.emit('focus.started', {
        sessionId: active.id,
        label: active.label,
        plannedMs: active.plannedMs,
      });
      void persist();
      return true;
    },

    confirmSwitchSession: () => {
      const pending = get().pendingSwitch;
      if (!pending) return;
      get().startSession({ ...pending, forceSwitch: true });
    },

    cancelSwitchSession: () => set({ pendingSwitch: null }),

    pauseSession: () => {
      const cur = get().active;
      if (!cur || cur.pausedAt !== null) return;
      const now = nowMs();
      clearPlannedTimeout();
      set({ active: { ...cur, pausedAt: now, lastHeartbeatAt: now } });
      eventBus.emit('focus.paused', { sessionId: cur.id, pausedAt: now });
      void persist();
    },

    resumeSession: () => {
      const cur = get().active;
      if (!cur || cur.pausedAt === null) return;
      const now = nowMs();
      const extraPaused = Math.max(0, now - cur.pausedAt);
      const updated: ActiveFocusSession = {
        ...cur,
        pausedAt: null,
        pausedMs: cur.pausedMs + extraPaused,
        lastHeartbeatAt: now,
      };
      set({ active: updated });
      schedulePlannedAlarm(updated);
      eventBus.emit('focus.resumed', { sessionId: updated.id, resumedAt: now });
      void persist();
    },

    completeSession: () => {
      const cur = get().active;
      if (!cur) return null;
      clearPlannedTimeout();
      const now = nowMs();
      const finalEnd = cur.pausedAt ?? now;
      const completed: FocusSession = {
        id: `foc-${now}-${Math.random().toString(36).slice(2, 6)}`,
        label: cur.label,
        kind: cur.kind,
        linkedRef: cur.linkedRef,
        startedAt: cur.startedAt,
        endedAt: Math.max(cur.startedAt + 1000, finalEnd),
        pausedMs: cur.pausedMs,
        plannedMs: cur.plannedMs,
      };
      const durationMs = Math.max(0, completed.endedAt - completed.startedAt - completed.pausedMs);
      set((s) => ({
        active: null,
        sessions: [completed, ...s.sessions],
        focusScreenOpen: false,
      }));
      syncStudyStatsSeam();
      eventBus.emit('focus.ended', {
        sessionId: completed.id,
        label: completed.label,
        durationMs,
      });
      void persist();
      return completed;
    },

    discardActiveSession: () => {
      const cur = get().active;
      clearPlannedTimeout();
      set({ active: null, recoveryPrompt: null, focusScreenOpen: false });
      if (cur) {
        eventBus.emit('focus.ended', {
          sessionId: cur.id,
          label: cur.label,
          durationMs: 0,
        });
      }
      syncStudyStatsSeam();
      void persist();
    },

    resolveRecovery: (keep) => {
      const rec = get().recoveryPrompt;
      if (!rec) return;
      if (!keep) {
        get().discardActiveSession();
        return;
      }
      const saved: FocusSession = {
        id: `foc-${rec.effectiveEndAt}-${Math.random().toString(36).slice(2, 6)}`,
        label: rec.active.label,
        kind: rec.active.kind,
        linkedRef: rec.active.linkedRef,
        startedAt: rec.active.startedAt,
        endedAt: rec.effectiveEndAt,
        pausedMs: rec.active.pausedMs,
        plannedMs: rec.active.plannedMs,
      };
      set((s) => ({
        active: null,
        recoveryPrompt: null,
        sessions: [saved, ...s.sessions],
      }));
      syncStudyStatsSeam();
      void persist();
    },

    deleteSession: (sessionId) => {
      set((s) => ({ sessions: s.sessions.filter((x) => x.id !== sessionId) }));
      syncStudyStatsSeam();
      void persist();
    },

    updateSessionLabel: (sessionId, label) => {
      const clean = label.trim();
      if (!clean) return;
      set((s) => ({
        sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, label: clean } : x)),
      }));
      void persist();
    },

    updateSettings: (patch) => {
      set((s) => ({ settings: { ...s.settings, ...patch } }));
      void persist();
    },

    setFocusScreenOpen: (open) => set({ focusScreenOpen: open }),
  };
});
