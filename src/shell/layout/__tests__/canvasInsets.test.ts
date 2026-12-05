import { describe, expect, it } from 'vitest';
import { CANVAS_INSETS, resolveCanvasInsets } from '../canvasInsets';
import { computeSnapRect } from '../layoutMath';

describe('dock-aware canvas insets (Phase 8h)', () => {
  it('keeps the existing Dock reservation when the Dock is always visible', () => {
    expect(resolveCanvasInsets('always')).toEqual(CANVAS_INSETS);
  });

  it('frees the Dock height for auto-hide and hidden modes', () => {
    expect(resolveCanvasInsets('auto-hide').bottomInset).toBeLessThan(CANVAS_INSETS.bottomInset);
    expect(resolveCanvasInsets('hidden').bottomInset).toBeLessThan(CANVAS_INSETS.bottomInset);
  });

  it('gives a maximized window more usable height without leaving the viewport', () => {
    const base = { width: 1200, height: 800 };
    const always = computeSnapRect('fullscreen', { ...base, ...resolveCanvasInsets('always') });
    const floating = computeSnapRect('fullscreen', {
      ...base,
      ...resolveCanvasInsets('auto-hide'),
    });

    expect(floating.h).toBeGreaterThan(always.h);
    expect(always.y + always.h).toBeLessThanOrEqual(base.height - CANVAS_INSETS.bottomInset);
    expect(floating.y + floating.h).toBeLessThanOrEqual(base.height);
  });
});
