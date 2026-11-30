// Phase 7a — pure outage classification, ported from `netpulse/db.py`.
// The multi-target state machine is reused from the existing Stage A pure
// module (src/services/network/outageTracker.ts) rather than duplicated.

import {
  createOutageTrackerState,
  DEFAULT_OUTAGE_CONFIG,
  stepOutageState,
  type OutageStepResult,
  type OutageTrackerConfig,
  type OutageTrackerState,
  type ProbeTickInput,
} from '@/services/network/outageTracker';

export {
  createOutageTrackerState,
  DEFAULT_OUTAGE_CONFIG,
  stepOutageState,
};
export type {
  OutageStepResult,
  OutageTrackerConfig,
  OutageTrackerState,
  ProbeTickInput,
};

export const INTERNAL_ERROR_KINDS = [
  'NameError', 'TypeError', 'ImportError', 'ModuleNotFoundError',
  'AttributeError', 'SyntaxError', 'IndentationError', 'KeyError',
  'IndexError', 'UnboundLocalError', 'ZeroDivisionError', 'RecursionError',
  'AssertionError', 'NotImplementedError', 'StopIteration',
] as const;

/** True when a stored reason describes a programming error, not the network. */
export function isInternalErrorReason(reason: string | null | undefined): boolean {
  if (!reason) return false;
  const text = String(reason);
  return INTERNAL_ERROR_KINDS.some(
    (kind) => text.startsWith(`${kind}:`) || text.includes(`: ${kind}:`),
  );
}

export type OutageClass = 'internal_error' | 'failed_test' | 'outage';

/** Read-time class for stored rows; never rewrites history. */
export function classifyOutage(reason: string | null | undefined): OutageClass {
  if (isInternalErrorReason(reason)) return 'internal_error';
  if ((reason ?? '').startsWith('Speed test failed:')) return 'failed_test';
  return 'outage';
}
