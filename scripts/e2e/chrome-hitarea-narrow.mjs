import assert from 'node:assert/strict';
import {
  assertNoFatalConsoleErrors,
  cleanupBrowser,
  openSoren,
  runCode,
} from './_chromeHelper.mjs';

function main() {
  try {
    openSoren(1440, 900);

    const res = runCode(`async (page) => {
      await page.waitForSelector('[data-testid="soren-desktop"]', { timeout: 15000 });
      await page.waitForSelector('[data-dock-app="notes"]', { timeout: 10000 });
      await page.click('[data-dock-app="network"]');
      await page.click('[data-dock-app="settings"]');
      // createLayoutPersister debounces writes by 300ms; wait until both windows are persisted before patching storage
      await page.waitForFunction(() => {
        const raw = JSON.parse(localStorage.getItem('soren:layout.v1') || '{}');
        return (
          Array.isArray(raw.windows) &&
          raw.windows.some((w) => w.appId === 'network') &&
          raw.windows.some((w) => w.appId === 'settings')
        );
      }, { timeout: 5000 });
      await page.waitForTimeout(50);

      // Force Network into a 300px wide frame in storage and reload cleanly
      await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('soren:layout.v1') || '{}');
        raw.windows = (raw.windows || []).map((w) =>
          w.appId === 'network' ? { ...w, mode: 'normal', minimized: false, w: 300, h: 360, x: 96, y: 120 } : w
        );
        localStorage.setItem('soren:layout.v1', JSON.stringify(raw));
      });
      await page.reload();
      await page.waitForSelector('[data-app-id="network"]', { timeout: 10000 });

      const bringSettings = async () => {
        const focused = await page.locator('[data-app-id="settings"][data-focused="true"]').count();
        if (!focused) {
          await page.click('[data-dock-app="settings"]');
          await page.waitForTimeout(100);
        }
        await page.click('nav[aria-label="Settings sections"] button:has-text("Windows")');
      };
      await bringSettings();

      const styles = {};
      for (const style of ['mac', 'windows', 'minimal']) {
        await page.click('[data-window-style-card="' + style + '"]');
        await page.waitForTimeout(100);
        styles[style] = await page.evaluate(() => {
          const win = document.querySelector('[data-app-id="network"]');
          const chrome = win?.querySelector('[data-window-chrome]');
          const overflowBtn = chrome?.querySelector('[data-chrome-overflow="true"]');
          const titleEl = chrome?.querySelector('[data-chrome-title="true"]');
          const hitTargets = Array.from(chrome?.querySelectorAll('[data-hit-target]') || []).map((b) => {
            const r = b.getBoundingClientRect();
            return { aria: b.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
          });
          return {
            actualW: win ? Math.round(win.getBoundingClientRect().width) : 0,
            hasOverflowBtn: Boolean(overflowBtn),
            titleTruncated: titleEl ? getComputedStyle(titleEl).textOverflow === 'ellipsis' : false,
            minW: Math.min(...hitTargets.map((t) => t.w)),
            minH: Math.min(...hitTargets.map((t) => t.h)),
            smallHits: hitTargets.filter((t) => t.w < 32 || t.h < 32).length,
          };
        });
      }

      await page.emulateMedia({ forcedColors: 'active' });
      await page.waitForTimeout(50);
      const forcedColorsActive = await page.evaluate(() => window.matchMedia('(forced-colors: active)').matches);
      await page.emulateMedia({ forcedColors: 'none' });

      return 'SOREN_P35_JSON:' + JSON.stringify({ styles, forcedColorsActive });
    }`);

    assert.equal(res.forcedColorsActive, true, 'Forced colors media query did not activate');
    for (const [s, data] of Object.entries(res.styles)) {
      assert.equal(data.actualW, 300, `${s} network window did not reload at 300px`);
      assert.equal(data.hasOverflowBtn, true, `${s} missing 300px overflow button`);
      assert.equal(data.titleTruncated, true, `${s} missing 300px title ellipsis`);
      assert.equal(data.smallHits, 0, `${s} has hit target smaller than 32x32`);
    }

    assertNoFatalConsoleErrors();
    console.log('[SCRIPT 2: HIT AREAS, NARROW 300PX & FORCED COLORS PASSED]');
    console.log(JSON.stringify(res, null, 2));
  } finally {
    cleanupBrowser();
  }
}

main();
