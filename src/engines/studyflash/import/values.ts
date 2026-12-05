// Phase 9a — value normalization for the StudyFlash reader.
//
// The source stores dates as `YYYY-MM-DD HH:MM:SS` (SQLite `datetime('now')`,
// which is UTC). Soren stores epoch milliseconds. Invalid values are reported,
// never silently coerced into plausible-looking data.

import { createHash } from 'node:crypto';

export function asString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return '';
}

export function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function asInt(value: unknown, fallback: number): number {
  const parsed = asFiniteNumber(value);
  return parsed === null ? fallback : Math.trunc(parsed);
}

export interface CleanText {
  text: string;
  oddEncoding: boolean;
  strippedBom: boolean;
}

const MOJIBAKE_RE = /Ã[\u0080-\u00BF]|Â[\u0080-\u00BF]|â€|ðŸ/;

/** Strip a leading UTF-8 BOM and flag it; replacement characters/control bytes are flagged too. */
export function cleanText(value: unknown): CleanText {
  let text = asString(value);
  const strippedBom = text.startsWith('\uFEFF');
  if (strippedBom) text = text.slice(1);
  const oddEncoding =
    strippedBom ||
    text.includes('\uFFFD') ||
    text.includes('\u0000') ||
    MOJIBAKE_RE.test(text);
  return { text, oddEncoding, strippedBom };
}

const LEGACY_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?)?$/;

/**
 * Parse a StudyFlash date as UTC. Returns null for an empty or invalid value;
 * callers decide whether to skip the row or fall back to "now".
 */
export function parseLegacyDate(value: unknown): number | null {
  const raw = asString(value).trim();
  if (!raw) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const match = LEGACY_DATE_RE.exec(raw);
  if (!match) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0', ms = '0'] = match;
  const parsed = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s),
    Number(ms.padEnd(3, '0')),
  );
  return Number.isFinite(parsed) ? parsed : null;
}

/** Legacy-compatible UTC timestamp string (`YYYY-MM-DD HH:MM:SS`). */
export function formatLegacyDate(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

export function sourceId(value: unknown): string {
  return asString(value).trim();
}

export function mappedId(prefix: string, value: unknown): string {
  return `sf-${prefix}-${sourceId(value)}`;
}

/** Stable duplicate key hash; report keys must not contain card text. */
export function hashKey(parts: Array<string | number>): string {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 12);
}

export function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}
