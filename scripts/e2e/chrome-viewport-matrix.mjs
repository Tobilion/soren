import assert from 'node:assert/strict';
import {
  assertNoFatalConsoleErrors,
  cleanupBrowser,
  openSoren,
  runCode,
} from './_chromeHelper.mjs';

function main() {
  try {
    openSoren(1920, 880);

    const res = runCode(`async (page) => {
      const viewports = [
        { width: 1920, height: 880 },
        { width: 1366, height: 768 },
        { width: 1280, height: 720 },
        { width: 2560, height: 1080 },
        { width: 1024, height: 768 },
      ];
      await page.waitForSelector('[data-testid="home-ask-section"]', { state: 'attached', timeout: 10000 });
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]', { timeout: 10000 });

      const homeRows = [];
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(80);
        homeRows.push(await page.evaluate(() => {
          const ask = document.querySelector('[data-testid="home-ask-section"]');
          const dock = document.querySelector('nav[aria-label="Application dock"]');
          const topbar = document.querySelector('header');
          const askRect = ask ? ask.getBoundingClientRect() : null;
          const dockRect = dock ? dock.getBoundingClientRect() : null;
          const topRect = topbar ? topbar.getBoundingClientRect() : null;
          return {
            viewport: window.innerWidth + 'x' + window.innerHeight,
            askVsDockOverlap: askRect && dockRect ? Math.max(0, Math.round(askRect.bottom - dockRect.top)) : 0,
            topClearanceOk: topRect ? topRect.height <= 40 : false,
          };
        }));
      }

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(80);
      for (const id of ['notes', 'reminders', 'settings']) {
        await page.click('[data-dock-app="' + id + '"]');
        await page.waitForTimeout(50);
      }
      await page.click('[data-app-id="notes"] [aria-label^="Maximize window"]');
      await page.click('[data-dock-app="reminders"]');
      await page.waitForTimeout(50);
      await page.click('[aria-label="Snap options for Reminders"]');
      await page.click('[role="menuitem"]:has-text("Snap Left Half")');
      await page.click('[data-dock-app="settings"]');
      await page.waitForTimeout(80);

      const windowRows = [];
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(100);
        windowRows.push(await page.evaluate(() => {
          const dock = document.querySelector('nav[aria-label="Application dock"]');
          const topbar = document.querySelector('header');
          const dockRect = dock ? dock.getBoundingClientRect() : null;
          const topRect = topbar ? topbar.getBoundingClientRect() : null;
          const topBottom = topRect ? topRect.bottom : 36;
          const dockTop = dockRect ? dockRect.top : window.innerHeight - 88;
          const wins = Array.from(document.querySelectorAll('[data-window-id]'));
          let outsideCanvas = 0;
          let clippedControls = 0;
          let overlapsTopOrDock = 0;
          for (const win of wins) {
            const r = win.getBoundingClientRect();
            if (r.left < -1 || r.right > window.innerWidth + 1 || r.top < topBottom - 1 || r.bottom > dockTop + 1) {
              outsideCanvas++;
            }
            if (r.top < topBottom - 1 || r.bottom > dockTop + 1) {
              overlapsTopOrDock++;
            }
            for (const b of win.querySelectorAll('[data-window-chrome] [data-hit-target]')) {
              const br = b.getBoundingClientRect();
              if (br.width < 32 || br.height < 32 || br.right > r.right + 1 || br.left < r.left - 1) {
                clippedControls++;
              }
            }
          }
          return {
            viewport: window.innerWidth + 'x' + window.innerHeight,
            windowCount: wins.length,
            outsideCanvas,
            clippedControls,
            overlapsTopOrDock,
          };
        }));
      }

      return 'SOREN_P35_JSON:' + JSON.stringify({ homeRows, windowRows });
    }`);

    const matrix = res.homeRows.map((h, idx) => ({
      viewport: h.viewport,
      clippedControls: res.windowRows[idx].clippedControls,
      outsideCanvas: res.windowRows[idx].outsideCanvas,
      topOrDockViolation: res.windowRows[idx].overlapsTopOrDock > 0 || !h.topClearanceOk ? 1 : 0,
      askVsDockOverlapPx: h.askVsDockOverlap,
    }));

    console.log('\n[F4_VIEWPORT_MATRIX]');
    console.table(matrix);

    for (const row of matrix) {
      assert.equal(row.clippedControls, 0, `${row.viewport} clipped controls`);
      assert.equal(row.outsideCanvas, 0, `${row.viewport} window outside canvas`);
      assert.equal(row.topOrDockViolation, 0, `${row.viewport} dock/TopBar clearance violation`);
      assert.equal(row.askVsDockOverlapPx, 0, `${row.viewport} AskBar overlaps dock`);
    }

    assertNoFatalConsoleErrors();
    console.log('[F4_VIEWPORT_MATRIX_PASSED]');
  } finally {
    cleanupBrowser();
  }
}

main();
