// Phase 10d — line parsing and repeat grouping.
//
// ANSI escapes and control characters are removed before a line reaches the
// renderer, so a log file cannot inject terminal control sequences into the UI.

import type { LogGroup, LogLine } from '@/contract/powerLogs';
import { matchLogLine } from './patterns';

// These expressions intentionally match control bytes so log content cannot
// inject terminal escape sequences into the renderer.
// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\u001B\[[0-9;?]*[ -/]*[@-~]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const MAX_LINE_LENGTH = 4096;
const MAX_MESSAGE_LENGTH = 500;

export function sanitizeLogLine(raw: string): string {
  return raw
    .replace(ANSI_PATTERN, '')
    .replace(CONTROL_PATTERN, '')
    .replace(/\r$/, '')
    .slice(0, MAX_LINE_LENGTH);
}

export function parseLogLine(raw: string, line: number): LogLine {
  const clean = sanitizeLogLine(raw);
  const pattern = matchLogLine(clean);
  if (!pattern) {
    return {
      line,
      raw: clean,
      patternId: null,
      title: 'No known pattern',
      severity: 'unknown',
      explanation: null,
      likelyCauses: [],
      suggestedNextStep: null,
      confidence: 0,
    };
  }
  return {
    line,
    raw: clean,
    patternId: pattern.id,
    title: pattern.title,
    severity: pattern.severity,
    explanation: pattern.explanation,
    likelyCauses: pattern.likelyCauses,
    suggestedNextStep: pattern.suggestedNextStep,
    confidence: pattern.confidence,
  };
}

export function parseLogText(text: string, firstLine = 1): LogLine[] {
  const lines: LogLine[] = [];
  let lineNumber = firstLine;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    lines.push(parseLogLine(raw, lineNumber));
    lineNumber += 1;
  }
  return lines;
}

/**
 * Grouping key ignores timestamps, ids and numbers so repeated errors with
 * different values (ports, request ids, durations) still collapse together.
 */
export function groupKey(line: LogLine): string {
  const normalized = line.raw
    .replace(/\b\d{4}-\d{2}-\d{2}[T ][\d:.+-]+Z?\b/g, '<timestamp>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<hex>')
    .replace(/\d+/g, '#')
    .slice(0, 240);
  return `${line.patternId ?? 'unknown'}:${normalized}`;
}

export function groupLogLines(lines: readonly LogLine[]): LogGroup[] {
  const groups = new Map<string, LogGroup>();
  for (const line of lines) {
    const key = groupKey(line);
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastLine = line.line;
      if (existing.samples.length < 3 && !existing.samples.includes(line.raw)) {
        existing.samples.push(line.raw);
      }
      continue;
    }
    groups.set(key, {
      key,
      patternId: line.patternId,
      title: line.title,
      severity: line.severity,
      explanation: line.explanation,
      likelyCauses: line.likelyCauses,
      suggestedNextStep: line.suggestedNextStep,
      confidence: line.confidence,
      message: line.raw.slice(0, MAX_MESSAGE_LENGTH),
      count: 1,
      firstLine: line.line,
      lastLine: line.line,
      samples: [line.raw.slice(0, MAX_MESSAGE_LENGTH)],
    });
  }
  return [...groups.values()];
}
