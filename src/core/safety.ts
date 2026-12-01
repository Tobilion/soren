export type RiskLevel = 'low' | 'medium' | 'high' | 'blocked';

export interface SafetyDecision {
  level: RiskLevel;
  reason: string;
  requiresCheckpoint: boolean;
  matchedRule: string;
}

export interface NormalizeOptions {
  /** Environment used to expand $VAR / ${VAR} / %VAR% before risk checks. */
  env?: Readonly<Record<string, string>>;
}

/**
 * Normalizes quotes, redundant whitespace, backslashes/escapes, common shell
 * obfuscation tricks, PowerShell/cmd variants and environment expansions so
 * patterns catch `rm  -rf`, `"rm" '-rf'`, `Remove-Item -Recurse -Force`,
 * `%TEMP%\..\..\` and `$HOME` pointing outside the project.
 */
export function normalizeCommandForRisk(raw: string, options: NormalizeOptions = {}): string {
  const env = options.env ?? {};
  const expanded = raw
    .replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name: string) => env[name] ?? '')
    .replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, name: string) => env[name] ?? '')
    .replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (_, name: string) => env[name] ?? '');
  return expanded
    .replace(/^>\s*/, '')
    .replace(/['"`]/g, '')
    .replace(/\\\\?/g, '/')
    .replace(/\bremove-item\b/gi, 'rm')
    .replace(/\brd\b(?=\s+\/s)/gi, 'rmdir')
    .replace(/\s\/(s|q|f)\b/gi, (_match, flag: string) => ` -${flag.toLowerCase()}`)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Splits chained commands so every segment is classified independently. */
export function splitCommandSegments(normalized: string): string[] {
  return normalized
    .split(/(?:&&|\|\||;|\|)/)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function hasRmRecursiveForce(cleanLower: string): boolean {
  if (!/\brm\b/.test(cleanLower)) return false;
  const hasR =
    /\s-[a-z]*r[a-z]*\b/.test(cleanLower) || /--recursive\b/.test(cleanLower);
  const hasF =
    /\s-[a-z]*f[a-z]*\b/.test(cleanLower) || /--force\b/.test(cleanLower);
  return hasR && hasF;
}

function deletesOutsideProjectRoot(cleanLower: string): boolean {
  if (!/\b(rm|rmdir|del|erase|rd|shred)\b/.test(cleanLower)) return false;
  return (
    /(?:^|\s)\/(?:\*|\s|$)/.test(cleanLower) ||
    /(?:^|\s)\/(?:etc|usr|var|bin|sbin|home|root|system|windows)\b/.test(cleanLower) ||
    /(?:^|\s)~(?:\/|\s|$)/.test(cleanLower) ||
    /(?:^|\s)\.\.(?:\/|\\|\s|$)/.test(cleanLower) ||
    /\bc:\\/.test(cleanLower) ||
    /\bc:\//.test(cleanLower) ||
    /\/windows\b/.test(cleanLower)
  );
}

export interface ClassifyOptions extends NormalizeOptions {
  fromKnownProjectScript?: boolean;
}

function writesOutsideKnownScripts(cleanLower: string): boolean {
  return (
    /(?:^|\s)>{1,2}\s*\S/.test(cleanLower) ||
    /(?:^|\s)(?:tee|touch|mkdir|mv|cp|chmod|chown|sed\s+-i|rm)\b/.test(cleanLower) ||
    /(?:^|\s)echo\b.*[<>]/.test(cleanLower)
  );
}

/**
 * Single shared risk classification engine used by both AskBar (`CommandService`)
 * and Console (`ConsoleService`).
 */
function classifySegment(
  normalizedCommand: string,
  options?: ClassifyOptions,
): SafetyDecision {
  const clean = normalizedCommand;
  const low = clean.toLowerCase();

  // Remote pipe to shell (including base64 decode pipes and subshell obfuscation)
  if (
    /\b(curl|wget)\b.*\|\s*(sh|bash|zsh|dash|ash|pwsh|powershell|python|node)\b/.test(low) ||
    /\|\s*base64\s+-d\s*\|\s*(sh|bash|zsh)\b/.test(low) ||
    /\$\(\s*(curl|wget)\b/.test(low)
  ) {
    return {
      level: 'blocked',
      reason: 'Piping remote scripts directly to a shell is blocked.',
      requiresCheckpoint: false,
      matchedRule: 'remote-pipe-shell',
    };
  }

  // System destruction & formatting
  if (
    /\b(mkfs|format\s+c:|shutdown|reboot|halt|poweroff)\b/.test(low) ||
    /\bdd\s+if=.*of=\/dev\//.test(low) ||
    /:\(\)\{\s*:\|:&\s*\};:/.test(normalizedCommand)
  ) {
    return {
      level: 'blocked',
      reason: 'System-level formatting, disk-overwrite, or power commands are blocked.',
      requiresCheckpoint: false,
      matchedRule: 'system-destructive',
    };
  }

  // Deleting outside workspace/project root or recursive root wipe
  if (deletesOutsideProjectRoot(low)) {
    return {
      level: 'blocked',
      reason: 'Deleting files outside the project root is blocked.',
      requiresCheckpoint: false,
      matchedRule: 'delete-outside-root',
    };
  }

  // Bare `rm -rf` or wildcard wipe (`rm -rf .`, `rm -rf *`)
  if (hasRmRecursiveForce(low)) {
    if (/(?:^|\s)(?:\.|\*|\.\*)\s*$/.test(low) || /\brm\s+-[a-z]*[rf]{2}[a-z]*\s*$/.test(low)) {
      return {
        level: 'blocked',
        reason: 'Recursive force-delete of current root or wildcard targets is blocked.',
        requiresCheckpoint: false,
        matchedRule: 'rm-rf-wildcard',
      };
    }
    return {
      level: 'high',
      reason: 'Recursive force delete (`rm -rf`). A local checkpoint will be created first.',
      requiresCheckpoint: true,
      matchedRule: 'rm-rf-target',
    };
  }

  // Privilege escalation
  if (/^sudo\s+/.test(low) || /\bsudo\s+rm\b/.test(low)) {
    return {
      level: 'blocked',
      reason: 'Elevated `sudo` commands are blocked inside Soren Console.',
      requiresCheckpoint: false,
      matchedRule: 'sudo-blocked',
    };
  }

  // High-risk destructive / publishing git & package commands
  if (
    /\bgit\s+reset\s+--hard\b/.test(low) ||
    /\bgit\s+clean\s+-[a-z]*f/.test(low) ||
    /\bnpm\s+publish\b/.test(low) ||
    /\bgit\s+push\b.*(?:\s--force(?:-with-lease)?\b|\s-[a-z]*f[a-z]*\b)/.test(low)
  ) {
    return {
      level: 'high',
      reason: 'Destructive git or registry publish action. A local checkpoint will be created first.',
      requiresCheckpoint: true,
      matchedRule: 'destructive-git-or-publish',
    };
  }

  // Always medium: installs, git mutations, containers, or file writes outside known scripts
  const alwaysMedium =
    /\b(npm\s+install|npm\s+i|pip\s+install|docker\s+compose\s+up|git\s+checkout|git\s+commit|git\s+merge|git\s+push)\b/.test(
      low,
    ) || writesOutsideKnownScripts(low);

  if (alwaysMedium) {
    return {
      level: 'medium',
      reason: 'Modifies packages, git state, containers, or files in the workspace.',
      requiresCheckpoint: false,
      matchedRule: 'workspace-mutation',
    };
  }

  // Verified known project script (dev, build, test, lint, git status) runs inline as low risk
  if (options?.fromKnownProjectScript) {
    return {
      level: 'low',
      reason: 'Known project script inside the registered workspace.',
      requiresCheckpoint: false,
      matchedRule: 'known-project-script',
    };
  }

  // Unscoped dev/build/test/python/node/custom npm run commands outside verified project scripts remain medium
  if (
    /\b(dev\s+server|npm\s+run\s+[a-z0-9:_-]+|npm\s+test)\b/.test(low) ||
    /^(python|node)\s+/.test(low)
  ) {
    return {
      level: 'medium',
      reason: 'Starts a local process or script outside verified project defaults.',
      requiresCheckpoint: false,
      matchedRule: 'workspace-process-or-script',
    };
  }

  return {
    level: 'low',
    reason: 'Read-only or deterministic safe workspace command.',
    requiresCheckpoint: false,
    matchedRule: 'safe-default',
  };
}

const SEVERITY: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2, blocked: 3 };
const auditTrail: Array<{ at: number; command: string; decision: SafetyDecision }> = [];
const AUDIT_LIMIT = 200;

/** Append-only in-memory safety audit log (capped); no secrets are stored. */
export function getSafetyAuditLog(): ReadonlyArray<{ at: number; command: string; decision: SafetyDecision }> {
  return [...auditTrail];
}

function recordAudit(command: string, decision: SafetyDecision): SafetyDecision {
  auditTrail.push({ at: Date.now(), command: command.slice(0, 500), decision });
  if (auditTrail.length > AUDIT_LIMIT) auditTrail.shift();
  return decision;
}

/**
 * Single shared risk classification engine used by AskBar and Console.
 * Every chained segment is classified; the strictest decision wins.
 */
export function classifyCommandRisk(
  rawCommand: string,
  options: ClassifyOptions = {},
): SafetyDecision {
  const normalized = normalizeCommandForRisk(rawCommand, options);
  const segments = splitCommandSegments(normalized);
  const decisions = segments.length ? segments.map((segment) => classifySegment(segment, options)) : [classifySegment(normalized, options)];
  const whole = normalized.toLowerCase();
  if (
    /\b(curl|wget)\b.*\|\s*(sh|bash|zsh|dash|ash|pwsh|powershell|python|node)\b/.test(whole) ||
    /\|\s*base64\s+-d?\s*\|\s*(sh|bash|zsh)\b/.test(whole)
  ) {
    return recordAudit(rawCommand, {
      level: 'blocked',
      reason: 'Piping remote scripts directly to a shell is blocked.',
      requiresCheckpoint: false,
      matchedRule: 'remote-pipe-shell',
    });
  }
  const strictest = decisions.reduce((a, b) => (SEVERITY[b.level] > SEVERITY[a.level] ? b : a));
  return recordAudit(rawCommand, strictest);
}

export class BlockedCommandError extends Error {
  constructor(public readonly decision: SafetyDecision) {
    super(`Blocked command (${decision.matchedRule}): ${decision.reason}`);
    this.name = 'BlockedCommandError';
  }
}

/** Executors MUST call this before spawn: blocked commands have no execution path. */
export function assertCommandExecutable(rawCommand: string, options: ClassifyOptions = {}): SafetyDecision {
  const decision = classifyCommandRisk(rawCommand, options);
  if (decision.level === 'blocked') throw new BlockedCommandError(decision);
  return decision;
}
