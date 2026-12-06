// Phase 10b — a small, dependency-free .gitignore matcher.
//
// Scope: the syntax real repositories use for ignoring source trees — comments,
// negation, directory-only rules, leading-slash anchoring, `*`, `?`, `**` and
// character classes. Nested .gitignore files are applied after their parent, so
// a nested rule can override a broader one. Ignored directories are pruned
// during traversal, matching git's behaviour for the common cases.

export interface IgnoreRule {
  /** Directory containing the .gitignore, relative to the project root ('' for root). */
  base: string;
  negated: boolean;
  directoryOnly: boolean;
  anchored: boolean;
  regex: RegExp;
}

function escapeRegex(value: string): string {
  return value.replace(/[.+^${}()|[\]\\]/g, '\\$&');
}

function globToRegex(pattern: string): string {
  let output = '';
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index];
    if (character === '*') {
      if (pattern[index + 1] === '*') {
        if (pattern[index + 2] === '/') {
          output += '(?:.*/)?';
          index += 2;
        } else {
          output += '.*';
          index += 1;
        }
      } else {
        output += '[^/]*';
      }
      continue;
    }
    if (character === '?') {
      output += '[^/]';
      continue;
    }
    if (character === '[') {
      const end = pattern.indexOf(']', index + 1);
      if (end > index + 1) {
        output += pattern.slice(index, end + 1);
        index = end;
        continue;
      }
    }
    output += escapeRegex(character);
  }
  return output;
}

function stripTrailingSpaces(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === ' ' && value[end - 2] !== '\\') end -= 1;
  return value.slice(0, end).replace(/\\ /g, ' ');
}

export function parseGitignore(content: string, base = ''): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    let line = stripTrailingSpaces(rawLine);
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('\\#')) line = line.slice(1);
    let negated = false;
    if (line.startsWith('!')) {
      negated = true;
      line = line.slice(1);
    } else if (line.startsWith('\\!')) {
      line = line.slice(1);
    }
    if (!line) continue;
    const directoryOnly = line.endsWith('/');
    if (directoryOnly) line = line.slice(0, -1);
    const anchored = line.startsWith('/') || line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    if (!line) continue;
    const prefix = base ? `${escapeRegex(base)}/` : '';
    const glob = globToRegex(line);
    const body = anchored ? `${prefix}${glob}` : `${prefix}(?:.*/)?${glob}`;
    rules.push({
      base,
      negated,
      directoryOnly,
      anchored,
      regex: new RegExp(`^${body}(?:$|/)`),
    });
  }
  return rules;
}

/** Last matching rule wins, as in git. */
function evaluateRules(
  rules: readonly IgnoreRule[],
  relativePath: string,
  isDirectory: boolean,
): boolean {
  let ignored = false;
  for (const rule of rules) {
    if (rule.directoryOnly && !isDirectory) continue;
    if (rule.regex.test(relativePath)) ignored = !rule.negated;
  }
  return ignored;
}

export function isIgnoredByRules(
  rules: readonly IgnoreRule[],
  relativePath: string,
  isDirectory: boolean,
): boolean {
  const normalized = relativePath.replace(/\\/g, '/');
  if (!isDirectory) {
    // A directory-only rule (for example `dist/`) also excludes its contents.
    const parts = normalized.split('/');
    let prefix = '';
    for (let index = 0; index < parts.length - 1; index += 1) {
      prefix = prefix ? `${prefix}/${parts[index]}` : parts[index];
      if (evaluateRules(rules, prefix, true)) return true;
    }
  }
  return evaluateRules(rules, normalized, isDirectory);
}
