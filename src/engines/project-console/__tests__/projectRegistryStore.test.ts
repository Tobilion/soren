// Phase 8c/8g — persisted Console project registry tests (throwaway temp dirs).

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  canonicalizePickedProjectPath,
  createConsoleProjectStore,
} from '../projectRegistryStore';
import { ProjectPathError } from '../projectRegistry';

function makeProject(name: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `soren-registry-${name}-`));
  const folder = path.join(root, name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    path.join(folder, 'package.json'),
    JSON.stringify({
      name,
      scripts: { dev: 'node server.js', build: 'node build.js', test: 'node test.js' },
      dependencies: { react: '^19.0.0', vite: '^7.0.0' },
    }),
  );
  fs.writeFileSync(path.join(folder, 'server.js'), 'setInterval(() => {}, 1000);\n');
  return folder;
}

describe('Console project registry store (Phase 8c/8g)', () => {
  it('registers, canonicalizes and persists a picked project', () => {
    const folder = makeProject('throwaway-app');
    const storeFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'soren-registry-file-')), 'projects.json');
    const store = createConsoleProjectStore(storeFile);
    const project = store.register(folder);

    expect(project.id).toBe('throwaway-app');
    expect(project.name).toBe('throwaway-app');
    expect(project.path).toBe(fs.realpathSync(folder));
    expect(project.scripts.dev).toBe('npm run dev');
    expect(project.stack).toContain('React');
    expect(store.register(folder).id).toBe(project.id);

    const reloaded = createConsoleProjectStore(storeFile);
    expect(reloaded.list()).toHaveLength(1);
    expect(reloaded.list()[0]).toMatchObject({ id: project.id, path: project.path });
  });

  it('drops entries whose folder disappeared and removes on request', () => {
    const folder = makeProject('removable-app');
    const storeFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'soren-registry-file-')), 'projects.json');
    const store = createConsoleProjectStore(storeFile);
    expect(store.register(folder).id).toBe('removable-app');
    expect(store.remove('missing')).toBe(false);
    expect(store.remove('removable-app')).toBe(true);
    expect(createConsoleProjectStore(storeFile).list()).toHaveLength(0);

    fs.rmSync(folder, { recursive: true, force: true });
    expect(() => store.register(folder)).toThrow(ProjectPathError);
  });

  it('rejects UNC, reserved names and trailing dots before registration', () => {
    for (const bad of ['\\\\server\\share\\app', 'C:\\Windows\\CON\\app', 'C:\\temp\\app.']) {
      expect(() => canonicalizePickedProjectPath(bad), bad).toThrow(ProjectPathError);
    }
  });
});
