// Packaged renderer target resolution (Phase 6f).

import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { resolveRendererTarget } from '../createWindow';

describe('resolveRendererTarget (Phase 6f)', () => {
  it('loads the built index.html from dist in packaged mode', () => {
    const target = resolveRendererTarget('C:\\app\\resources\\app\\dist\\main');
    expect(target).toEqual({
      kind: 'file',
      file: path.join('C:\\app\\resources\\app\\dist\\main', '../index.html'),
    });
  });

  it('loads the Vite dev server when SOREN_DEV_URL is set', () => {
    const target = resolveRendererTarget('C:\\app\\dist\\main', 'http://localhost:3000');
    expect(target).toEqual({ kind: 'url', url: 'http://localhost:3000' });
  });
});
