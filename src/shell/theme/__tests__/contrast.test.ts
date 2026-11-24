import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { AccentId, ResolvedWindowChromeStyle, ThemeId } from '@/contract';
import { passesAA, wcagRatio } from '../contrast';
import { ACCENT_PRESETS, THEME_PRESETS, resolveAccentPair } from '../presets';

import themesData from '@/ui/themes.json';

const THEME_IDS: ThemeId[] = ['cream', 'graphite', 'midnight'];
const ACCENT_IDS: AccentId[] = ['ember', 'lime', 'violet', 'rose', 'teal', 'gold'];
const CHROME_STYLE_IDS: ResolvedWindowChromeStyle[] = ['mac', 'windows', 'minimal'];

test('all 3 themes x 6 accents meet WCAG AA (>= 4.5:1) for body text, headings, and accents', () => {
  for (const themeId of THEME_IDS) {
    const theme = THEME_PRESETS[themeId];
    const bodyOnSurface = wcagRatio(theme.tokens.text, theme.tokens.surface);
    const bodyOnBg = wcagRatio(theme.tokens.text, theme.tokens.bg);
    const headingOnSurface = wcagRatio(theme.tokens.heading, theme.tokens.surface);

    assert.equal(
      passesAA(theme.tokens.text, theme.tokens.surface),
      true,
      `${themeId} body text on surface failed AA (${bodyOnSurface}:1)`,
    );
    assert.equal(
      passesAA(theme.tokens.text, theme.tokens.bg),
      true,
      `${themeId} body text on bg failed AA (${bodyOnBg}:1)`,
    );
    assert.equal(
      passesAA(theme.tokens.heading, theme.tokens.surface),
      true,
      `${themeId} heading on surface failed AA (${headingOnSurface}:1)`,
    );

    for (const accentId of ACCENT_IDS) {
      assert.ok(ACCENT_PRESETS[accentId], `Missing accent preset ${accentId}`);
      const pair = resolveAccentPair(themeId, accentId);
      const accentOnSurface = wcagRatio(pair.accent, theme.tokens.surface);
      const contrastOnAccent = wcagRatio(pair.contrast, pair.accent);

      assert.equal(
        passesAA(pair.accent, theme.tokens.surface),
        true,
        `${themeId} + ${accentId}: accent on surface failed AA (${accentOnSurface}:1)`,
      );
      assert.equal(
        passesAA(pair.contrast, pair.accent),
        true,
        `${themeId} + ${accentId}: accent-contrast on accent failed AA (${contrastOnAccent}:1)`,
      );
    }

    const homePalette = themesData.homeColors[themeId];
    const greetRatio = wcagRatio(homePalette.greet, theme.tokens.bg);
    assert.equal(
      passesAA(homePalette.greet, theme.tokens.bg),
      true,
      `${themeId} home greeting on bg failed AA (${greetRatio}:1)`,
    );
    for (const [idx, pHex] of homePalette.p.entries()) {
      const pRatio = wcagRatio(pHex, theme.tokens.bg);
      assert.equal(
        passesAA(pHex, theme.tokens.bg),
        true,
        `${themeId} --home-p${idx + 1} (${pHex}) on bg (${theme.tokens.bg}) failed AA (${pRatio}:1)`,
      );
    }
  }
});

test('window chrome 3 styles x 3 themes pass title (>= 4.5:1) and glyph (>= 3.0:1) contrast', () => {
  const rows: Array<{
    theme: ThemeId;
    style: ResolvedWindowChromeStyle;
    titleRatio: number;
    glyphRatio: number;
    closeHoverRatio: number;
  }> = [];

  for (const themeId of THEME_IDS) {
    const theme = THEME_PRESETS[themeId];
    const chrome = themesData.chromeTokens[themeId];
    const titleRatio = wcagRatio(theme.tokens.text, theme.tokens.surface);
    const closeHoverRatio = wcagRatio(chrome.closeHoverFg, chrome.closeHover);

    assert.ok(titleRatio >= 4.5, `${themeId} chrome title ratio ${titleRatio}:1 < 4.5`);
    assert.ok(closeHoverRatio >= 4.5, `${themeId} close-hover ratio ${closeHoverRatio}:1 < 4.5`);

    for (const styleId of CHROME_STYLE_IDS) {
      let minGlyphRatio: number;
      if (styleId === 'mac') {
        minGlyphRatio = Math.min(
          wcagRatio(chrome.fg, chrome.close),
          wcagRatio(chrome.fg, chrome.min),
          wcagRatio(chrome.fg, chrome.zoom),
        );
      } else {
        minGlyphRatio = Math.min(
          wcagRatio(theme.tokens.text, theme.tokens.surface),
          wcagRatio(theme.tokens.text, chrome.hover),
          closeHoverRatio,
        );
      }
      assert.ok(
        minGlyphRatio >= 3.0,
        `${themeId}/${styleId} glyph contrast ${minGlyphRatio}:1 < 3.0`,
      );
      rows.push({
        theme: themeId,
        style: styleId,
        titleRatio,
        glyphRatio: minGlyphRatio,
        closeHoverRatio,
      });
    }
  }

  console.log('\n[CHROME_CONTRAST_MATRIX]');
  console.table(rows);
  assert.equal(rows.length, 9);
});
