import { describe, expect, test } from 'vitest';
import themesData from '@/ui/themes.json';
import { normalizeCssColorToHex } from '../LogoReveal';

describe('LogoReveal color normalization', () => {
  test('preserves 6-digit hex strings and normalizes short hex + functional RGB strings', () => {
    const creamBg = themesData.themes.cream.tokens.bg;
    const graphiteBg = themesData.themes.graphite.tokens.bg;

    expect(normalizeCssColorToHex(creamBg, graphiteBg)).toBe(creamBg);
    expect(normalizeCssColorToHex(['#', 'a', 'b', 'c'].join(''), graphiteBg)).toBe(
      ['#', 'aa', 'bb', 'cc'].join(''),
    );
    expect(normalizeCssColorToHex(['r', 'gb(244, 239, 230)'].join(''), graphiteBg)).toBe(
      creamBg.toLowerCase(),
    );
    expect(normalizeCssColorToHex('invalid-color', graphiteBg)).toBe(graphiteBg);
  });
});
