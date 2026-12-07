// Phase 10d — known log patterns.
//
// Patterns live in JSON so they can be reviewed without reading code. Each
// entry carries a real sample line; the test suite asserts every sample still
// matches its own pattern.

import { z } from 'zod';
import dotnetPatterns from './patterns/dotnet.json';
import databasePatterns from './patterns/database.json';
import genericPatterns from './patterns/generic.json';
import networkPatterns from './patterns/network.json';
import nodePatterns from './patterns/node.json';
import pythonPatterns from './patterns/python.json';

const PatternSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  severity: z.enum(['critical', 'error', 'warn', 'info', 'debug']),
  regex: z.string().min(1),
  flags: z.string(),
  explanation: z.string().min(1),
  likelyCauses: z.array(z.string().min(1)).min(1).max(4),
  suggestedNextStep: z.string().min(1),
  sample: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

const PatternFileSchema = z.array(PatternSchema);

export interface LogPattern {
  id: string;
  title: string;
  severity: 'critical' | 'error' | 'warn' | 'info' | 'debug';
  source: string;
  flags: string;
  explanation: string;
  likelyCauses: string[];
  suggestedNextStep: string;
  sample: string;
  confidence: number;
  regex: RegExp;
}

function compile(source: string, entries: unknown): LogPattern[] {
  const parsed = PatternFileSchema.parse(entries);
  return parsed.map((entry) => ({
    ...entry,
    source,
    regex: new RegExp(entry.regex, entry.flags),
  }));
}

export const LOG_PATTERNS: readonly LogPattern[] = [
  ...compile('node', nodePatterns),
  ...compile('python', pythonPatterns),
  ...compile('dotnet', dotnetPatterns),
  ...compile('database', databasePatterns),
  ...compile('network', networkPatterns),
  ...compile('generic', genericPatterns),
];

export function matchLogLine(line: string): LogPattern | null {
  for (const pattern of LOG_PATTERNS) {
    pattern.regex.lastIndex = 0;
    if (pattern.regex.test(line)) return pattern;
  }
  return null;
}
