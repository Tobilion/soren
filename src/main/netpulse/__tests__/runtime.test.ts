// Phase 7b — polling guard and resume-gap tests (no real processes).

import { describe, expect, it } from 'vitest';
import {
  applyProbeTick,
  getOutageState,
  handleResume,
  netpulseTickMessage,
  shouldPoll,
} from '../runtime';

describe('NetPulse main runtime (Phase 7b)', () => {
  it('polls only when the window is visible and the OS is awake', () => {
    expect(shouldPoll(true, false)).toBe(true);
    expect(shouldPoll(false, false)).toBe(false);
    expect(shouldPoll(true, true)).toBe(false);
    expect(shouldPoll(false, true)).toBe(false);
  });

  it('converts validated poll-tick messages and ignores others', () => {
    const tick = netpulseTickMessage({
      type: 'poll-tick',
      timestampMs: 1_000,
      targets: [{ target: '1.1.1.1', ok: false }, { target: '8.8.8.8', ok: false }],
    });
    expect(tick?.timestampMs).toBe(1_000);
    expect(netpulseTickMessage({ type: 'probe-result' })).toBeNull();
    expect(netpulseTickMessage(null)).toBeNull();
  });

  it('feeds ticks into the outage state machine', () => {
    const failed = {
      timestampMs: 2_000,
      targets: [{ target: '1.1.1.1', ok: false }, { target: '8.8.8.8', ok: false }],
    };
    expect(applyProbeTick({ timestampMs: 1_000, targets: failed.targets }).openedOutage).toBeNull();
    expect(applyProbeTick(failed).openedOutage?.targetsFailed).toHaveLength(2);
    expect(getOutageState().activeOutage).not.toBeNull();
  });

  it('resets an active outage after a long sleep gap', () => {
    expect(handleResume(3_000_000)).toBe(true);
    expect(getOutageState().activeOutage).toBeNull();
    expect(handleResume(3_001_000)).toBe(false);
  });
});
