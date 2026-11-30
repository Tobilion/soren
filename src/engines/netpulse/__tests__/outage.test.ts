// Phase 7a — outage classification + state-machine characterization tests
// ported from netpulse/db.py and the Stage A outageTracker suite.

import { describe, expect, it } from 'vitest';
import {
  classifyOutage,
  createOutageTrackerState,
  isInternalErrorReason,
  stepOutageState,
  type ProbeTickInput,
} from '../outage';

const tick = (timestampMs: number, failed: string[]): ProbeTickInput => ({
  timestampMs,
  targets: ['cloudflare-1.1.1.1', 'google-8.8.8.8', 'lagos-ixp'].map((target) => ({
    target,
    ok: !failed.includes(target),
  })),
});

describe('outage classification (Phase 7a)', () => {
  it('separates programming errors, failed tests and outages', () => {
    expect(isInternalErrorReason('NameError: bad')).toBe(true);
    expect(isInternalErrorReason('Speed test failed: TypeError: bad')).toBe(true);
    expect(isInternalErrorReason('Timed out')).toBe(false);
    expect(classifyOutage('NameError: bad')).toBe('internal_error');
    expect(classifyOutage('Speed test failed: connection reset')).toBe('failed_test');
    expect(classifyOutage('unreachable')).toBe('outage');
    expect(classifyOutage(null)).toBe('outage');
  });
});

describe('outage state machine (Phase 7a)', () => {
  it('opens after two consecutive failed ticks across two independent targets', () => {
    let state = createOutageTrackerState();
    let result = stepOutageState(state, tick(0, ['cloudflare-1.1.1.1', 'google-8.8.8.8']));
    expect(result.openedOutage).toBeNull();
    state = result.state;
    result = stepOutageState(state, tick(3_000, ['cloudflare-1.1.1.1', 'google-8.8.8.8']));
    expect(result.openedOutage?.targetsFailed).toHaveLength(2);
    expect(result.state.activeOutage?.startMs).toBe(0);
  });

  it('does not open on a single failed target', () => {
    let state = createOutageTrackerState();
    for (let i = 0; i < 3; i += 1) {
      state = stepOutageState(state, tick(i * 1_000, ['cloudflare-1.1.1.1'])).state;
    }
    expect(state.activeOutage).toBeNull();
  });

  it('closes only after two consecutive healthy ticks (hysteresis)', () => {
    let state = createOutageTrackerState();
    state = stepOutageState(state, tick(0, ['cloudflare-1.1.1.1', 'google-8.8.8.8'])).state;
    state = stepOutageState(state, tick(1_000, ['cloudflare-1.1.1.1', 'google-8.8.8.8'])).state;
    let result = stepOutageState(state, tick(2_000, []));
    expect(result.closedOutage).toBeNull();
    expect(result.state.consecutivePassTicks).toBe(1);
    result = stepOutageState(result.state, tick(3_000, []));
    expect(result.closedOutage?.endMs).toBe(3_000);
    expect(result.state.activeOutage).toBeNull();
  });

  it('ignores a sleep/clock gap larger than 60s without creating an outage', () => {
    let state = createOutageTrackerState();
    state = stepOutageState(state, tick(0, ['cloudflare-1.1.1.1', 'google-8.8.8.8'])).state;
    const result = stepOutageState(state, tick(61_000, ['cloudflare-1.1.1.1', 'google-8.8.8.8']));
    expect(result.ignoredClockGap).toBe(true);
    expect(result.openedOutage).toBeNull();
    expect(result.state.consecutiveFailTicks).toBe(0);
  });
});
