export interface PathResolution {
  root: string;
  resolved: string;
  isWithinRoot: boolean;
}

export function resolveAppDataPath(segment: string): PathResolution {
  const clean = segment.replace(/[^a-zA-Z0-9._/-]/g, '');
  return {
    root: 'soren://appdata',
    resolved: `soren://appdata/${clean.replace(/^\/+/, '')}`,
    isWithinRoot: !clean.includes('..'),
  };
}
