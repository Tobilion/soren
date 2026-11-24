import type { NetworkOutage } from './network.types';

export interface ProbeTargetObservation {
  target: string;
  ok: boolean;
}

export interface ProbeTickInput {
  timestampMs: number;
  targets: ProbeTargetObservation[];
}

export interface OutageTrackerConfig {
  openAfterConsecutiveFails: number;
  minFailedTargets: number;
  closeAfterConsecutivePasses: number;
  maxProbeGapMs: number;
}

export const DEFAULT_OUTAGE_CONFIG: OutageTrackerConfig = {
  openAfterConsecutiveFails: 2,
  minFailedTargets: 2,
  closeAfterConsecutivePasses: 2,
  maxProbeGapMs: 60_000,
};

export interface OutageTrackerState {
  activeOutage: NetworkOutage | null;
  consecutiveFailTicks: number;
  consecutivePassTicks: number;
  pendingStartMs: number | null;
  pendingFailedTargets: string[];
  lastTickMs: number | null;
}

export function createOutageTrackerState(): OutageTrackerState {
  return {
    activeOutage: null,
    consecutiveFailTicks: 0,
    consecutivePassTicks: 0,
    pendingStartMs: null,
    pendingFailedTargets: [],
    lastTickMs: null,
  };
}

export interface OutageStepResult {
  state: OutageTrackerState;
  openedOutage: NetworkOutage | null;
  closedOutage: NetworkOutage | null;
  ignoredClockGap: boolean;
}

/**
 * Pure multi-target outage state machine:
 * - Opens after N consecutive failed ticks across >= 2 distinct targets.
 * - Closes with hysteresis after M consecutive healthy ticks.
 * - A clock/sleep gap (> maxProbeGapMs) resets transient counters and NEVER creates an outage.
 */
export function stepOutageState(
  prev: OutageTrackerState,
  tick: ProbeTickInput,
  config: OutageTrackerConfig = DEFAULT_OUTAGE_CONFIG,
): OutageStepResult {
  if (prev.lastTickMs !== null && tick.timestampMs - prev.lastTickMs > config.maxProbeGapMs) {
    return {
      state: {
        ...prev,
        consecutiveFailTicks: 0,
        consecutivePassTicks: 0,
        pendingStartMs: null,
        pendingFailedTargets: [],
        lastTickMs: tick.timestampMs,
      },
      openedOutage: null,
      closedOutage: null,
      ignoredClockGap: true,
    };
  }

  const failedTargets = Array.from(
    new Set(tick.targets.filter((t) => !t.ok).map((t) => t.target)),
  );
  const isFailedTick = failedTargets.length >= config.minFailedTargets;

  if (isFailedTick) {
    const nextFailCount = prev.consecutiveFailTicks + 1;
    const mergedTargets = Array.from(new Set([...prev.pendingFailedTargets, ...failedTargets]));
    const firstFailTs = prev.pendingStartMs ?? tick.timestampMs;

    if (!prev.activeOutage && nextFailCount >= config.openAfterConsecutiveFails) {
      const opened: NetworkOutage = {
        id: `out-${firstFailTs}`,
        startMs: firstFailTs,
        endMs: null,
        durationMs: Math.max(0, tick.timestampMs - firstFailTs),
        cause: 'unknown',
        targetsFailed: mergedTargets,
      };
      return {
        state: {
          activeOutage: opened,
          consecutiveFailTicks: nextFailCount,
          consecutivePassTicks: 0,
          pendingStartMs: null,
          pendingFailedTargets: [],
          lastTickMs: tick.timestampMs,
        },
        openedOutage: opened,
        closedOutage: null,
        ignoredClockGap: false,
      };
    }

    if (prev.activeOutage) {
      const updatedActive: NetworkOutage = {
        ...prev.activeOutage,
        durationMs: Math.max(0, tick.timestampMs - prev.activeOutage.startMs),
        targetsFailed: Array.from(
          new Set([...prev.activeOutage.targetsFailed, ...failedTargets]),
        ),
      };
      return {
        state: {
          ...prev,
          activeOutage: updatedActive,
          consecutiveFailTicks: nextFailCount,
          consecutivePassTicks: 0,
          lastTickMs: tick.timestampMs,
        },
        openedOutage: null,
        closedOutage: null,
        ignoredClockGap: false,
      };
    }

    return {
      state: {
        ...prev,
        consecutiveFailTicks: nextFailCount,
        consecutivePassTicks: 0,
        pendingStartMs: firstFailTs,
        pendingFailedTargets: mergedTargets,
        lastTickMs: tick.timestampMs,
      },
      openedOutage: null,
      closedOutage: null,
      ignoredClockGap: false,
    };
  }

  // Healthy tick
  if (prev.activeOutage) {
    const nextPassCount = prev.consecutivePassTicks + 1;
    if (nextPassCount >= config.closeAfterConsecutivePasses) {
      const closed: NetworkOutage = {
        ...prev.activeOutage,
        endMs: tick.timestampMs,
        durationMs: Math.max(1000, tick.timestampMs - prev.activeOutage.startMs),
      };
      return {
        state: {
          activeOutage: null,
          consecutiveFailTicks: 0,
          consecutivePassTicks: 0,
          pendingStartMs: null,
          pendingFailedTargets: [],
          lastTickMs: tick.timestampMs,
        },
        openedOutage: null,
        closedOutage: closed,
        ignoredClockGap: false,
      };
    }

    return {
      state: {
        ...prev,
        consecutiveFailTicks: 0,
        consecutivePassTicks: nextPassCount,
        lastTickMs: tick.timestampMs,
      },
      openedOutage: null,
      closedOutage: null,
      ignoredClockGap: false,
    };
  }

  return {
    state: {
      activeOutage: null,
      consecutiveFailTicks: 0,
      consecutivePassTicks: prev.consecutivePassTicks + 1,
      pendingStartMs: null,
      pendingFailedTargets: [],
      lastTickMs: tick.timestampMs,
    },
    openedOutage: null,
    closedOutage: null,
    ignoredClockGap: false,
  };
}
