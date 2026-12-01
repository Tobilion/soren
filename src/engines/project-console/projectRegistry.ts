// Phase 8c — project registry containment rules. Pure functions; the native
// folder picker lives in main (`src/main/console/projectRegistry.ts`).

import fs from 'node:fs';
import path from 'node:path';

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export interface ContainmentOptions {
  realpath?: (candidate: string) => string;
  roots: readonly string[];
}

export class ProjectPathError extends Error {
  constructor(reason: string) {
    super(`Project path rejected: ${reason}`);
    this.name = 'ProjectPathError';
  }
}

/** Rejects UNC paths, reserved names and trailing dots/spaces before realpath. */
export function assertSafeProjectSyntax(input: string): void {
  if (!input || !input.trim()) throw new ProjectPathError('empty path');
  if (/^\\\\|^\\\/|^\/\//.test(input)) throw new ProjectPathError('UNC path');
  for (const segment of input.split(/[\\/]/)) {
    if (RESERVED.test(segment.replace(/[. ]+$/, ''))) throw new ProjectPathError(`reserved name ${segment}`);
    if (/[. ]$/.test(segment) && segment !== '.' && segment !== '..') {
      throw new ProjectPathError(`trailing dot/space in ${segment}`);
    }
  }
}

/** Canonicalizes a project candidate and proves it stays under an allowed root. */
export function canonicalizeProjectPath(input: string, options: ContainmentOptions): string {
  assertSafeProjectSyntax(input);
  const realpath = options.realpath ?? ((candidate: string) => fs.realpathSync(candidate));
  let resolved: string;
  try {
    resolved = realpath(input);
  } catch {
    throw new ProjectPathError('path does not exist or cannot be resolved');
  }
  const normalized = path.resolve(resolved).toLowerCase();
  const inside = options.roots.some((root) => {
    const base = path.resolve(root).toLowerCase();
    return normalized === base || normalized.startsWith(base + path.sep.toLowerCase());
  });
  if (!inside) throw new ProjectPathError('outside allowed roots');
  return path.resolve(resolved);
}
