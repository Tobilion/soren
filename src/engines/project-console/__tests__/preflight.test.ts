// Phase 8h — npm package.json preflight. Uses throwaway temp folders only.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  findPackageJsonSubfolders,
  isNpmProjectCommand,
  preflightNpmCommand,
  resolveInsideProject,
} from '../preflight';

const tempRoots: string[] = [];

function tempProject(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-preflight-'));
  tempRoots.push(root);
  return root;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe('npm preflight (Phase 8h)', () => {
  it('recognizes only npm commands that need a project package.json', () => {
    expect(isNpmProjectCommand('npm run dev')).toBe(true);
    expect(isNpmProjectCommand('npm test')).toBe(true);
    expect(isNpmProjectCommand('npm install')).toBe(true);
    expect(isNpmProjectCommand('npx vitest run')).toBe(true);
    expect(isNpmProjectCommand('git status')).toBe(false);
    expect(isNpmProjectCommand('npm --version')).toBe(false);
  });

  it('accepts a project with a root package.json', () => {
    const root = tempProject();
    fs.writeFileSync(path.join(root, 'package.json'), '{}');
    expect(preflightNpmCommand(root, 'npm run dev')).toEqual({ ok: true, cwd: root });
  });

  it('refuses npm when the root package.json is missing and reports the folder', () => {
    const root = tempProject();
    const result = preflightNpmCommand(root, 'npm run dev');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('NO_PACKAGE_JSON');
    expect(result.message).toContain(root);
    expect(result.message).toContain('No package.json');
    expect(result.subfolders).toEqual([]);
  });

  it('offers immediate subfolders that contain a package.json', () => {
    const root = tempProject();
    fs.mkdirSync(path.join(root, 'client'));
    fs.writeFileSync(path.join(root, 'client', 'package.json'), '{}');
    fs.mkdirSync(path.join(root, 'node_modules'));
    fs.writeFileSync(path.join(root, 'node_modules', 'package.json'), '{}');
    const result = preflightNpmCommand(root, 'npm run dev');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('NO_PACKAGE_JSON');
    expect(result.subfolders).toEqual(['client']);
    expect(result.message).toContain('client');
  });

  it('runs from a subfolder when that subfolder has a package.json', () => {
    const root = tempProject();
    fs.mkdirSync(path.join(root, 'client'));
    fs.writeFileSync(path.join(root, 'client', 'package.json'), '{}');
    expect(preflightNpmCommand(root, 'npm run dev', 'client')).toEqual({
      ok: true,
      cwd: path.join(root, 'client'),
    });
  });

  it('rejects a requested folder outside the registered project', () => {
    const root = tempProject();
    const outside = tempProject();
    const result = preflightNpmCommand(root, 'npm run dev', outside);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('OUTSIDE_PROJECT');
    expect(resolveInsideProject(root, '../outside')).toBeNull();
  });

  it('does not require package.json for non-npm commands', () => {
    const root = tempProject();
    expect(preflightNpmCommand(root, 'git status')).toEqual({ ok: true, cwd: root });
  });

  it('limits subfolder discovery and ignores dependency folders', () => {
    const root = tempProject();
    for (const name of ['a', 'b', 'c']) {
      fs.mkdirSync(path.join(root, name));
      fs.writeFileSync(path.join(root, name, 'package.json'), '{}');
    }
    fs.mkdirSync(path.join(root, '.git'));
    fs.writeFileSync(path.join(root, '.git', 'package.json'), '{}');
    expect(findPackageJsonSubfolders(root, 2)).toEqual(['a', 'b']);
  });
});
