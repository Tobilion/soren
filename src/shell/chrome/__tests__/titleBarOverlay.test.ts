import { describe, expect, it } from 'vitest';
import {
  compositeOver,
  parseCssColor,
  resolveTitleBarOverlayColors,
  toOpaqueCss,
} from '../titleBarOverlay';

describe('title bar overlay colors (Phase 8h)', () => {
  it('parses hex and rgb/rgba computed colors', () => {
    expect(parseCssColor('#f4efe6')).toEqual({ r: 244, g: 239, b: 230, a: 1 });
    expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor('rgba(14, 14, 16, 0.76)')).toEqual({
      r: 14,
      g: 14,
      b: 16,
      a: 0.76,
    });
    expect(parseCssColor('not-a-color')).toBeNull();
  });

  it('composites a translucent TopBar color over the page background', () => {
    const overWhite = compositeOver(
      { r: 255, g: 0, b: 0, a: 0.5 },
      { r: 255, g: 255, b: 255, a: 1 },
    );
    expect(toOpaqueCss(overWhite)).toBe('rgb(255, 128, 128)');
  });

  it('returns an opaque overlay color and the theme text color', () => {
    const colors = resolveTitleBarOverlayColors({
      topbarBg: 'rgba(244, 239, 230, 0.78)',
      pageBg: 'rgb(244, 239, 230)',
      text: 'rgb(28, 26, 23)',
    });
    expect(colors.color).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(colors.symbolColor).toBe('rgb(28, 26, 23)');
  });

  it('falls back to the page background when the TopBar color is invalid', () => {
    const colors = resolveTitleBarOverlayColors({
      topbarBg: 'invalid',
      pageBg: 'rgb(10, 18, 36)',
      text: '',
    });
    expect(colors.color).toBe('rgb(10, 18, 36)');
    expect(colors.symbolColor).toBe('#1c1a17');
  });
});
