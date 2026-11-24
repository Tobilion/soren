import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  assertNoFatalConsoleErrors,
  cleanupBrowser,
  openSoren,
  pw,
  runCode,
} from './_chromeHelper.mjs';

function main() {
  fs.mkdirSync('.playwright-cli', { recursive: true });
  try {
    openSoren(1440, 900);

    // 1. Open 4 windows (minimized, snapped-left, fullscreen, normal) & verify outer-rect invariance across all 4 style choices
    const report = runCode(`async (page) => {
      await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]', { timeout: 8000 });
      const bringFront = async (id) => {
        const focused = await page.locator('[data-app-id="' + id + '"][data-focused="true"]').count();
        if (!focused) {
          await page.click('[data-dock-app="' + id + '"]');
          await page.waitForTimeout(70);
        }
      };

      for (const id of ['network', 'reminders', 'notes', 'settings']) {
        await page.click('[data-dock-app="' + id + '"]');
        await page.waitForTimeout(50);
      }
      await page.waitForTimeout(120);

      await bringFront('network');
      await page.click('[data-app-id="network"] [aria-label^="Minimize window"]');
      await bringFront('reminders');
      await page.click('[aria-label="Snap options for Reminders"]');
      await page.click('[role="menuitem"]:has-text("Snap Left Half")');
      await bringFront('notes');
      await page.click('[data-app-id="notes"] [aria-label^="Maximize window"]');
      await bringFront('settings');
      await page.click('nav[aria-label="Settings sections"] button:has-text("Windows")');
      await page.waitForSelector('[data-window-style-card="mac"]');

      const readState = async () => {
        await page.waitForTimeout(90);
        return await page.evaluate(() => {
          const rawLayout = JSON.parse(localStorage.getItem('soren:layout.v1') || '{}');
          return {
            chromeHeight: getComputedStyle(document.documentElement).getPropertyValue('--chrome-height').trim(),
            winRadius: getComputedStyle(document.documentElement).getPropertyValue('--win-radius').trim(),
            persisted: (rawLayout.windows || []).map((w) => ({
              appId: w.appId,
              mode: w.mode,
              minimized: w.minimized,
              x: Math.round(w.x),
              y: Math.round(w.y),
              w: Math.round(w.w),
              h: Math.round(w.h),
            })),
          };
        });
      };

      const byStyle = {};
      for (const choice of ['mac', 'windows', 'minimal', 'auto']) {
        await page.click('[data-window-style-card="' + choice + '"]');
        byStyle[choice] = await readState();
      }
      return 'SOREN_P35_JSON:' + JSON.stringify({ byStyle });
    }`);

    // 2. 20x rapid switch stress test + Graphite Windows & Minimal captures
    const rapidReport = runCode(`async (page) => {
      const bringFront = async (id) => {
        const focused = await page.locator('[data-app-id="' + id + '"][data-focused="true"]').count();
        if (!focused) {
          await page.click('[data-dock-app="' + id + '"]');
          await page.waitForTimeout(70);
        }
      };

      await bringFront('settings');
      const cycle = ['windows', 'minimal', 'mac', 'auto'];
      await page.evaluate((arr) => {
        for (let i = 0; i < 20; i++) {
          const btn = document.querySelector('[data-window-style-card="' + arr[i % 4] + '"]');
          if (btn) btn.click();
        }
      }, cycle);
      await page.waitForTimeout(120);
      const afterRapid = await page.evaluate(() => ({
        rootStyle: document.documentElement.getAttribute('data-chrome-style'),
        visibleWindows: document.querySelectorAll('[data-window-id]').length,
      }));

      await bringFront('notes');
      const zoomBtn = page.locator('[data-app-id="notes"] [data-chrome-action="zoom"], [data-app-id="notes"] [data-chrome-action="maximize"]');
      const lbl = await zoomBtn.getAttribute('aria-label');
      if (lbl && lbl.startsWith('Restore')) {
        await zoomBtn.click();
        await page.waitForTimeout(100);
      }

      await bringFront('settings');
      await page.click('nav[aria-label="Settings sections"] button:has-text("Appearance")');
      await page.click('[data-theme-card="graphite"]');
      await page.click('nav[aria-label="Settings sections"] button:has-text("Windows")');
      await page.click('[data-window-style-card="windows"]');
      await bringFront('notes');
      await page.waitForTimeout(120);

      return 'SOREN_P35_JSON:' + JSON.stringify({ afterRapid });
    }`);

    pw(['screenshot', '--filename', '.playwright-cli/p35-graphite-windows.png']);

    runCode(`async (page) => {
      const focused = await page.locator('[data-app-id="settings"][data-focused="true"]').count();
      if (!focused) {
        await page.click('[data-dock-app="settings"]');
        await page.waitForTimeout(90);
      }
      await page.click('[data-window-style-card="minimal"]');
      const notesFocused = await page.locator('[data-app-id="notes"][data-focused="true"]').count();
      if (!notesFocused) {
        await page.click('[data-dock-app="notes"]');
        await page.waitForTimeout(120);
      }
      return 'SOREN_P35_JSON:{}';
    }`);

    pw(['screenshot', '--filename', '.playwright-cli/p35-graphite-minimal.png']);

    const baseRects = report.byStyle.mac.persisted;
    assert.equal(baseRects.length, 4, 'Expected 4 open/tracked windows');
    for (const c of ['windows', 'minimal', 'auto']) {
      assert.deepEqual(report.byStyle[c].persisted, baseRects, `Outer rects changed on ${c}`);
    }
    assert.equal(report.byStyle.mac.chromeHeight, '36px');
    assert.equal(report.byStyle.mac.winRadius, '16px');
    assert.equal(report.byStyle.windows.chromeHeight, '32px');
    assert.equal(report.byStyle.windows.winRadius, '8px');
    assert.equal(report.byStyle.minimal.chromeHeight, '36px');
    assert.equal(report.byStyle.minimal.winRadius, '12px');

    assertNoFatalConsoleErrors();
    console.log('[SCRIPT 1: CHROME STYLES & INVARIANCE PASSED]');
    console.log(JSON.stringify({ rapidAfter: rapidReport.afterRapid, checkedChoices: Object.keys(report.byStyle) }));
  } finally {
    cleanupBrowser();
  }
}

main();
