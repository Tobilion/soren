// Single source of truth for app data directories (Soren Stage B).
//
// The renderer-facing stub (Stage A) uses virtual paths (`soren://appdata/...`).
// The Electron main process calls `setElectronUserData(app.getPath('userData'))`
// from `src/main/main.ts` before any service reads a path, so exactly one base
// is used everywhere. Every consumer must go through `resolveAppDataPath`.
// Never import `electron` here: core is renderer-safe and must stay so.

export interface PathResolution {
  root: string;
  resolved: string;
  isWithinRoot: boolean;
}

let electronUserData: string | null = null;

export function setElectronUserData(dir: string): void {
  electronUserData = dir;
}

export function getElectronUserData(): string | null {
  return electronUserData;
}

function cleanSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9._/-]/g, '').replace(/^\/+/, '').replace(/\/+$/, '');
}

function joinBase(base: string, segment: string): string {
  const clean = cleanSegment(segment);
  return base.replace(/\/+$/, '') + '/' + clean;
}

/**
 * Resolve an app-data-relative segment (e.g. `notes/v1/notes.json`) to an absolute
 * path. `isWithinRoot` is false only for segments that try to escape the base.
 */
export function resolveAppDataPath(segment: string): PathResolution {
  const clean = cleanSegment(segment);
  const hasEscape = segment.split(/[\\/]/).some((part) => part === '..');
  const root = electronUserData ?? 'soren://appdata';
  const resolved = electronUserData ? joinBase(electronUserData, segment) : `soren://appdata/${clean}`;
  return { root, resolved, isWithinRoot: !hasEscape };
}
