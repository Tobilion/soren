// Phase 7b — main-side NetPulse child control and polling guard. The pure
// outage state machine comes from the engine; this module owns the child handle
// and the "no polling while minimized/suspended" rule.

import {
  createOutageTrackerState,
  stepOutageState,
  type OutageStepResult,
  type OutageTrackerState,
  type ProbeTickInput,
} from '@/engines/netpulse/outage';

export const NETPULSE_TARGETS = ['1.1.1.1', '8.8.8.8'];
export const NETPULSE_POLL_MS = 5_000;
export const MAX_RESUME_GAP_MS = 60_000;

export interface NetpulseChild {
  postMessage(message: unknown): void;
}

let child: NetpulseChild | null = null;
let outageState = createOutageTrackerState();
let latestSample: import('@/contract/services').NetworkPulseSample | null = null;

export function setNetpulseChild(next: NetpulseChild | null): void {
  child = next;
}

export function sendToNetpulse(message: unknown): void {
  child?.postMessage(message);
}

export function startPolling(): void {
  sendToNetpulse({ type: 'poll-start', targets: NETPULSE_TARGETS, intervalMs: NETPULSE_POLL_MS });
}

export function stopPolling(): void {
  sendToNetpulse({ type: 'poll-stop' });
}

/** Never probe while the window is hidden/minimized or the OS is suspended. */
export function shouldPoll(windowVisible: boolean, suspended: boolean): boolean {
  return windowVisible && !suspended;
}

export function applyProbeTick(tick: ProbeTickInput): OutageStepResult {
  const result = stepOutageState(outageState, tick);
  outageState = result.state;
  return result;
}

/** Sleep/resume gaps reset transient streaks; the state machine also guards ticks. */
export function handleResume(nowMs: number): boolean {
  const last = outageState.activeOutage?.startMs ?? null;
  const gap = last === null ? false : nowMs - last > MAX_RESUME_GAP_MS;
  if (gap) outageState = createOutageTrackerState();
  return gap;
}

export function getOutageState(): OutageTrackerState {
  return outageState;
}

export function setLatestSample(sample: import('@/contract/services').NetworkPulseSample): void {
  latestSample = sample;
}

export function getLatestSample(): import('@/contract/services').NetworkPulseSample | null {
  return latestSample;
}

export function netpulseTickMessage(message: unknown): ProbeTickInput | null {
  if (typeof message !== 'object' || message === null) return null;
  const candidate = message as { type?: unknown; timestampMs?: unknown; targets?: unknown };
  if (candidate.type !== 'poll-tick' || typeof candidate.timestampMs !== 'number' || !Array.isArray(candidate.targets)) {
    return null;
  }
  return { timestampMs: candidate.timestampMs, targets: candidate.targets as ProbeTickInput['targets'] };
}
