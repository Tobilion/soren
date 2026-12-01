// Phase 8c — project registry containment tests (throwaway temp dirs only).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertSafeProjectSyntax, canonicalizeProjectPath, ProjectPathError } from '../projectRegistry';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-console-registry-'));
const inside = path.join(root, 'projects', 'oja');
fs.mkdirSync(inside, { recursive: true });

describe('project registry containment (Phase 8c)', () => {
  it('accepts a real directory under an allowed root', () => {
    expect(canonicalizeProjectPath(inside, { roots: [path.join(root, 'projects')] })).toBe(fs.realpathSync(inside));
  });

  it('rejects traversal, UNC, reserved names and trailing dots/spaces', () => {
    for (const bad of [
      '\\\\server\\share\\project',
      'C:\\Windows\\CON\\project',
      path.join(root, 'projects', 'oja.'),
      path.join(root, 'projects', 'oja '),
    ]) {
      expect(() => assertSafeProjectSyntax(bad), bad).toThrow(ProjectPathError);
    }
  });

  it('rejects paths whose realpath escapes the root (junction simulation)', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-console-outside-'));
    expect(() =>
      canonicalizeProjectPath(outside, {
        roots: [path.join(root, 'projects')],
        realpath: () => outside,
      }),
    ).toThrow(/outside allowed roots/);
  });
});
