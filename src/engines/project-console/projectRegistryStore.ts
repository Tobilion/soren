// Phase 8c/8g — persisted Console project registry (main process only).
//
// Paths enter the registry exclusively through the native folder picker, so the
// dialog is the user's explicit authorization. Every entry is still re-validated
// with the shared containment rules (syntax, realpath, directory check) on load
// and on write, and execution later uses only the stored canonical root.

import fs from 'node:fs';
import path from 'node:path';
import { ConsoleProjectSchema, type ConsoleProject } from '@/contract/consoleEngine';
import { ProjectPathError, assertSafeProjectSyntax } from './projectRegistry';

interface RegistryFile {
  version: 1;
  projects: ConsoleProject[];
}

export interface RegistryDeps {
  realpath?: (candidate: string) => string;
  stat?: (candidate: string) => { isDirectory(): boolean };
  readFile?: (candidate: string) => string;
  writeFile?: (candidate: string, data: string) => void;
  rename?: (from: string, to: string) => void;
  mkdir?: (candidate: string) => void;
}

function readJson<T>(file: string, deps: RegistryDeps): T | null {
  try {
    const readFile = deps.readFile ?? ((candidate: string) => fs.readFileSync(candidate, 'utf8'));
    return JSON.parse(readFile(file)) as T;
  } catch {
    return null;
  }
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'project';
}

interface PackageInfo {
  name?: string;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
}

function readPackageInfo(root: string, deps: RegistryDeps): PackageInfo {
  const raw = readJson<{
    name?: unknown;
    scripts?: Record<string, unknown>;
    dependencies?: Record<string, unknown>;
    devDependencies?: Record<string, unknown>;
  }>(path.join(root, 'package.json'), deps);
  const scripts: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw?.scripts ?? {})) {
    if (typeof value === 'string' && value.trim()) scripts[key] = value.trim();
  }
  const dependencies: Record<string, string> = {};
  for (const source of [raw?.dependencies, raw?.devDependencies]) {
    for (const [key, value] of Object.entries(source ?? {})) {
      if (typeof value === 'string') dependencies[key] = value;
    }
  }
  return {
    name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : undefined,
    scripts,
    dependencies,
  };
}

function detectStack(deps: Record<string, string>, isPython: boolean): string {
  const parts: string[] = [];
  if (isPython) parts.push('Python');
  if (deps.react) parts.push('React');
  if (deps.vite) parts.push('Vite');
  if (deps.next) parts.push('Next.js');
  if (deps.vue) parts.push('Vue');
  if (deps.typescript || deps['@types/node']) parts.push('TypeScript');
  if (deps.tailwindcss) parts.push('Tailwind');
  return parts.length ? parts.join(' + ') : 'Unknown stack';
}

function buildScripts(root: string, info: PackageInfo, isPython: boolean): ConsoleProject['scripts'] {
  if (isPython) {
    return {
      dev: fs.existsSync(path.join(root, 'main.py')) ? 'python main.py' : 'python app.py',
      build: 'python -m build',
      test: 'pytest',
      lint: 'ruff check .',
      install: 'pip install -r requirements.txt',
    };
  }
  return {
    dev: info.scripts.dev ? 'npm run dev' : info.scripts.start ? 'npm start' : 'npm run dev',
    build: 'npm run build',
    test: info.scripts.test ? 'npm test' : 'npm run test',
    lint: info.scripts.lint ? 'npm run lint' : 'npm run lint',
    install: 'npm install',
  };
}

export interface ConsoleProjectStore {
  list(): ConsoleProject[];
  find(id: string): ConsoleProject | null;
  register(candidate: string): ConsoleProject;
  remove(id: string): boolean;
}

export function canonicalizePickedProjectPath(
  candidate: string,
  deps: Pick<RegistryDeps, 'realpath' | 'stat'> = {},
): string {
  assertSafeProjectSyntax(candidate);
  const realpath = deps.realpath ?? ((value: string) => fs.realpathSync(value));
  const stat = deps.stat ?? ((value: string) => fs.statSync(value));
  let resolved: string;
  try {
    resolved = realpath(candidate);
  } catch {
    throw new ProjectPathError('path does not exist or cannot be resolved');
  }
  if (!stat(resolved).isDirectory()) throw new ProjectPathError('not a directory');
  return path.resolve(resolved);
}

export function createConsoleProjectStore(
  filePath: string,
  deps: RegistryDeps = {},
): ConsoleProjectStore {
  const writeFile = deps.writeFile ?? ((candidate: string, data: string) => fs.writeFileSync(candidate, data, 'utf8'));
  const rename = deps.rename ?? ((from: string, to: string) => fs.renameSync(from, to));
  const mkdir = deps.mkdir ?? ((candidate: string) => fs.mkdirSync(candidate, { recursive: true }));

  let projects: ConsoleProject[] = [];

  const load = (): void => {
    const stored = readJson<RegistryFile>(filePath, deps);
    const candidates = Array.isArray(stored?.projects) ? stored.projects : [];
    const seen = new Set<string>();
    projects = [];
    for (const entry of candidates) {
      const parsed = ConsoleProjectSchema.safeParse(entry);
      if (!parsed.success) continue;
      try {
        const canonical = canonicalizePickedProjectPath(parsed.data.path, deps);
        if (canonical.toLowerCase() !== path.resolve(parsed.data.path).toLowerCase()) continue;
      } catch {
        continue;
      }
      if (seen.has(parsed.data.id)) continue;
      seen.add(parsed.data.id);
      projects.push(parsed.data);
    }
  };

  const persist = (): void => {
    mkdir(path.dirname(filePath));
    const payload: RegistryFile = { version: 1, projects };
    const temporary = `${filePath}.tmp`;
    writeFile(temporary, JSON.stringify(payload, null, 2));
    rename(temporary, filePath);
  };

  load();

  return {
    list: () => [...projects],
    find: (id) => projects.find((project) => project.id === id) ?? null,
    register(candidate) {
      const root = canonicalizePickedProjectPath(candidate, deps);
      const existing = projects.find(
        (project) => path.resolve(project.path).toLowerCase() === root.toLowerCase(),
      );
      if (existing) return existing;

      const info = readPackageInfo(root, deps);
      const folderName = path.basename(root);
      const isPython = fs.existsSync(path.join(root, 'requirements.txt')) && !info.name;
      const baseId = slugify(info.name ?? folderName);
      let id = baseId;
      let suffix = 2;
      while (projects.some((project) => project.id === id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      const aliases = [...new Set([id, folderName.toLowerCase(), (info.name ?? '').toLowerCase()])]
        .filter(Boolean);
      const scripts = buildScripts(root, info, isPython);
      const project: ConsoleProject = {
        id,
        name: info.name ?? folderName,
        path: root,
        stack: detectStack(info.dependencies, isPython),
        localPathHint: folderName,
        devCommand: scripts.dev,
        aliases,
        scripts,
      };
      projects.push(project);
      persist();
      return project;
    },
    remove(id) {
      const next = projects.filter((project) => project.id !== id);
      if (next.length === projects.length) return false;
      projects = next;
      persist();
      return true;
    },
  };
}
