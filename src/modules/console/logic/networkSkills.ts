// Phase 8h — deterministic NetPulse chat skills. These helpers are pure so the
// matching and outage filtering can be tested without the NetworkService.

import type { Result } from '@/contract';
import type {
  ConsoleNetworkOutageSummary,
  ConsoleNetworkSkill,
} from './chat';

interface OutageLike {
  id: string;
  startMs: number;
  endMs: number | null;
  durationMs: number;
  targetsFailed: string[];
}

const SPEED_TEST = /\bspeed\s*(?:test|check)\b/i;
const TODAY = /\btoday\b/i;
const OUTAGE = /\boutages?\b/i;
const LAST_OUTAGE = /\b(?:last|latest|most\s+recent)\b/i;
const ONLINE =
  /\b(?:am\s+i|are\s+we|is\s+my|is\s+the)\b[^.?!\n]*\b(?:online|offline|connected)\b/i;
const INTERNET_STATUS =
  /\bhow(?:'s|\s+is)\s+(?:my|the)\s+(?:internet|connection|network)\b|\b(?:internet|network|connection)\s+(?:status|check|health)\b/i;

export function matchNetworkSkill(input: string): ConsoleNetworkSkill | null {
  const text = input.trim();
  if (!text) return null;
  if (SPEED_TEST.test(text)) return 'speed_test';
  if (OUTAGE.test(text) && TODAY.test(text)) return 'outages_today';
  if (OUTAGE.test(text) && LAST_OUTAGE.test(text)) return 'last_outage';
  if (ONLINE.test(text) || INTERNET_STATUS.test(text)) return 'status';
  return null;
}

/**
 * Ookla consent is optional in the service interface. Missing, failed or denied
 * consent must open the consent dialog instead of running the CLI.
 */
export function needsSpeedTestConsent(
  consent: Result<{ granted: boolean; at: number | null }> | undefined,
): boolean {
  return !(consent?.ok && consent.value.granted);
}

export function filterOutagesToday<T extends OutageLike>(
  outages: readonly T[],
  now = Date.now(),
): T[] {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const dayStart = startOfDay.getTime();
  const dayEnd = dayStart + 86_400_000;
  return outages.filter(
    (outage) => (outage.endMs ?? now) >= dayStart && outage.startMs < dayEnd,
  );
}

export function latestOutage<T extends OutageLike>(outages: readonly T[]): T | null {
  if (outages.length === 0) return null;
  return [...outages].sort((a, b) => b.startMs - a.startMs)[0]!;
}

export function summarizeOutages<T extends OutageLike>(
  outages: readonly T[],
): ConsoleNetworkOutageSummary[] {
  return [...outages]
    .sort((a, b) => b.startMs - a.startMs)
    .map((outage) => ({
      id: outage.id,
      startMs: outage.startMs,
      endMs: outage.endMs,
      durationMs: outage.durationMs,
      targetsFailed: [...outage.targetsFailed],
    }));
}

export function formatOutageDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'under a minute';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`;
}
