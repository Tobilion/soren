import type { CommandPlan } from '@/contract';
import { classifyCommandRisk, type SafetyDecision } from '@/core/safety';
import { MOCK_PROJECTS, type MockProjectEntry } from '@/services/projects/projects.mock';

export type ConsoleIntent =
  | 'dev_server'
  | 'run_tests'
  | 'git_status'
  | 'install_deps'
  | 'build_project'
  | 'lint_project'
  | 'raw_command';

export interface MatchedProjectCandidate {
  id: string;
  name: string;
  score: number;
}

export interface ConsoleCommandPlan extends CommandPlan {
  intent: ConsoleIntent;
  longRunning: boolean;
  safety: SafetyDecision;
  explanation: string;
  /** Absolute folder the command runs in (the registered project root). */
  cwd: string;
  fuzzyCorrectedFrom?: string;
}

export interface ProjectResolution {
  project: MockProjectEntry | null;
  ambiguous: MockProjectEntry[];
  fuzzyFrom?: string;
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function resolveProjectSlot(
  rawSlot: string,
  projects: readonly MockProjectEntry[] = MOCK_PROJECTS,
): ProjectResolution {
  const clean = rawSlot
    .trim()
    .toLowerCase()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^(the|project|app|repo)\s+/i, '');

  if (!clean) {
    return { project: null, ambiguous: [] };
  }

  for (const p of projects) {
    if (
      p.id.toLowerCase() === clean ||
      p.name.toLowerCase() === clean ||
      p.aliases.includes(clean)
    ) {
      return { project: p, ambiguous: [] };
    }
  }

  const substringHits = projects.filter(
    (p) =>
      p.id.toLowerCase().includes(clean) ||
      p.name.toLowerCase().includes(clean) ||
      p.aliases.some((al) => al.includes(clean)),
  );
  if (substringHits.length === 1) {
    return { project: substringHits[0], ambiguous: [] };
  }
  if (substringHits.length > 1) {
    return { project: null, ambiguous: substringHits };
  }

  const scored: Array<{ entry: MockProjectEntry; dist: number }> = [];
  for (const p of projects) {
    const keys = [p.id.toLowerCase(), p.name.toLowerCase(), ...p.aliases];
    let bestDist = Infinity;
    for (const key of keys) {
      const d = levenshtein(clean, key);
      if (d < bestDist) bestDist = d;
    }
    const maxDist = clean.length <= 4 ? 1 : clean.length <= 7 ? 2 : 3;
    if (bestDist <= maxDist) {
      scored.push({ entry: p, dist: bestDist });
    }
  }

  scored.sort((a, b) => a.dist - b.dist);
  if (scored.length === 1) {
    return { project: scored[0].entry, ambiguous: [], fuzzyFrom: rawSlot.trim() };
  }
  if (scored.length > 1) {
    if (scored[0].dist < scored[1].dist) {
      return { project: scored[0].entry, ambiguous: [], fuzzyFrom: rawSlot.trim() };
    }
    return {
      project: null,
      ambiguous: scored.filter((s) => s.dist === scored[0].dist).map((s) => s.entry),
    };
  }

  return { project: null, ambiguous: [] };
}

export function detectProjectInCommand(
  clean: string,
  projects: readonly MockProjectEntry[] = MOCK_PROJECTS,
): MockProjectEntry | null {
  const low = clean.toLowerCase();
  for (const p of projects) {
    const tokens = [p.id.toLowerCase(), p.name.toLowerCase(), ...p.aliases];
    if (
      tokens.some((t) =>
        new RegExp(`\\b${t.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i').test(low),
      )
    ) {
      return p;
    }
  }
  return null;
}

function riskSeverity(level: SafetyDecision['level']): number {
  switch (level) {
    case 'low':
      return 0;
    case 'medium':
      return 1;
    case 'high':
      return 2;
    case 'blocked':
      return 3;
  }
}

export function buildConsolePlan(params: {
  rawCommand: string;
  resolvedCommand: string;
  cwd: string;
  project: string;
  intent: ConsoleIntent;
  summary: string;
  explanation: string;
  longRunning?: boolean;
  fuzzyCorrectedFrom?: string;
  fromKnownProjectScript?: boolean;
}): ConsoleCommandPlan {
  const opts = params.fromKnownProjectScript ? { fromKnownProjectScript: true } : undefined;
  const safety = classifyCommandRisk(params.resolvedCommand, opts);
  const rawSafety = classifyCommandRisk(params.rawCommand, opts);
  const effectiveSafety =
    riskSeverity(rawSafety.level) > riskSeverity(safety.level) ? rawSafety : safety;

  const isDevLongRunning =
    Boolean(params.longRunning) ||
    params.intent === 'dev_server' ||
    /\b(npm\s+run\s+dev|docker\s+compose\s+up|watch)\b/i.test(params.resolvedCommand);

  const steps =
    effectiveSafety.level === 'blocked'
      ? ['Rejected by Soren safety rules before execution']
      : effectiveSafety.level === 'high'
        ? [`Create checkpoint in ${params.project}`, `Run in ${params.cwd}`, `Execute: ${params.resolvedCommand}`]
        : [`Verify ${params.project} workspace root`, `Run in ${params.cwd}`, `Execute: ${params.resolvedCommand}`];

  return {
    id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    rawCommand: params.rawCommand,
    project: params.project,
    resolvedCommand: params.resolvedCommand,
    cwd: params.cwd,
    risk: effectiveSafety.level,
    reason: effectiveSafety.reason,
    summary: params.summary,
    steps,
    intent: params.intent,
    longRunning: effectiveSafety.level !== 'blocked' && isDevLongRunning,
    safety: effectiveSafety,
    explanation: params.explanation,
    fuzzyCorrectedFrom: params.fuzzyCorrectedFrom,
  };
}
