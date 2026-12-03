// Phase 8h — npm-script preflight. npm needs a package.json in the working
// folder; this check runs before any spawn and never executes the command.

import fs from 'node:fs';
import path from 'node:path';

export type NpmPreflightResult =
  | { ok: true; cwd: string }
  | {
      ok: false;
      code: 'NO_PACKAGE_JSON' | 'OUTSIDE_PROJECT' | 'PROJECT_NOT_FOUND';
      message: string;
      subfolders: string[];
    };

const NPM_PROJECT_COMMAND = /^\s*(?:npm\s+(?:run|test|start|install|ci|exec)\b|npx\b)/i;

export function isNpmProjectCommand(command: string): boolean {
  return NPM_PROJECT_COMMAND.test(command);
}

/** Resolves a requested folder and refuses anything outside the registered root. */
export function resolveInsideProject(root: string, requested?: string): string | null {
  const resolvedRoot = path.resolve(root);
  const target = requested ? path.resolve(resolvedRoot, requested) : resolvedRoot;
  const relative = path.relative(resolvedRoot, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return target;
}

/** Immediate subfolders that contain a package.json, excluding dependency folders. */
export function findPackageJsonSubfolders(root: string, limit = 5): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const found: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    if (fs.existsSync(path.join(root, entry.name, 'package.json'))) {
      found.push(entry.name);
      if (found.length >= limit) break;
    }
  }
  return found;
}

export function preflightNpmCommand(
  root: string,
  command: string,
  requestedCwd?: string,
): NpmPreflightResult {
  const cwd = resolveInsideProject(root, requestedCwd);
  if (!cwd) {
    return {
      ok: false,
      code: 'OUTSIDE_PROJECT',
      message: 'The requested folder is outside the registered project.',
      subfolders: [],
    };
  }

  if (!isNpmProjectCommand(command)) return { ok: true, cwd };
  if (fs.existsSync(path.join(cwd, 'package.json'))) return { ok: true, cwd };

  const subfolders = findPackageJsonSubfolders(cwd);
  const found = subfolders.length
    ? ` Found package.json in: ${subfolders.join(', ')}.`
    : '';
  return {
    ok: false,
    code: 'NO_PACKAGE_JSON',
    message: `No package.json in ${cwd}. npm cannot run there.${found}`,
    subfolders,
  };
}
