// 6e2 WebGL2 fallback probe (Phase 6 audit).

import { describe, expect, it, vi } from 'vitest';
import { hasWebGL2Support } from '../webglSupport';

function installDocument(getContext: () => unknown): void {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({ getContext }),
    },
  });
}

function uninstallDocument(): void {
  delete (globalThis as { document?: unknown }).document;
}

describe('hasWebGL2Support (6e2)', () => {
  it('returns false when there is no DOM', () => {
    uninstallDocument();
    expect(hasWebGL2Support()).toBe(false);
  });

  it('returns false when getContext("webgl2") returns null (static fallback branch)', () => {
    installDocument(() => null);
    expect(hasWebGL2Support()).toBe(false);
    uninstallDocument();
  });

  it('returns false when getContext throws', () => {
    installDocument(() => {
      throw new Error('webgl blocked');
    });
    expect(hasWebGL2Support()).toBe(false);
    uninstallDocument();
  });

  it('returns true and releases the probe context when WebGL2 is available', () => {
    const loseContext = vi.fn();
    installDocument(() => ({ getExtension: () => ({ loseContext }) }) as unknown as WebGL2RenderingContext);
    expect(hasWebGL2Support()).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
    uninstallDocument();
  });
});
