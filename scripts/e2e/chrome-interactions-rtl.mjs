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
      await page.click('[data-dock-app="notes"]');
      await page.click('[data-dock-app="settings"]');
      await page.waitForTimeout(140);

      // Focus Notes cleanly
      const notesFocused = await page.locator('[data-app-id="notes"][data-focused="true"]').count();
      if (!notesFocused) await page.click('[data-dock-app="notes"]');
      await page.waitForTimeout(120);

      // Ensure Notes starts normal (not fullscreen), double-click to expand and double-click to restore
      const fsBtn = page.locator('[data-app-id="notes"] [data-chrome-action="zoom"], [data-app-id="notes"] [data-chrome-action="maximize"]');
      if ((await fsBtn.getAttribute('aria-label'))?.startsWith('Restore')) {
        await fsBtn.click();
        await page.waitForTimeout(140);
      }

      const beforeDbl = await page.locator('[data-app-id="notes"]').boundingBox();
      const c1 = await page.locator('[data-app-id="notes"] [data-window-chrome]').boundingBox();
      await page.mouse.dblclick(c1.x + c1.width / 2, c1.y + c1.height / 2);
      await page.waitForTimeout(160);
      const duringDbl = await page.locator('[data-app-id="notes"]').boundingBox();
      const c2 = await page.locator('[data-app-id="notes"] [data-window-chrome]').boundingBox();
      await page.mouse.dblclick(c2.x + c2.width / 2, c2.y + c2.height / 2);
      await page.waitForTimeout(160);
      const afterDbl = await page.locator('[data-app-id="notes"]').boundingBox();

      // Drag Notes titlebar while dispatching live storage style change
      const dragC = await page.locator('[data-app-id="notes"] [data-window-chrome]').boundingBox();
      await page.mouse.move(dragC.x + dragC.width / 2, dragC.y + dragC.height / 2);
      await page.mouse.down();
      await page.mouse.move(dragC.x + dragC.width / 2 + 40, dragC.y + dragC.height / 2 + 20);
      const midDragOk = await page.evaluate(() => {
        window.dispatchEvent(new StorageEvent('storage', {
          key: 'soren:windows.v1',
          newValue: JSON.stringify({ style: 'windows', snapEnabled: true, snapThresholdPx: 24, defaultLaunchSize: 'comfortable', radiusOverridePx: null }),
        }));
        return Boolean(document.querySelector('[data-app-id="notes"]'));
      });
      await page.mouse.up();
      await page.waitForTimeout(100);

      // Focus Settings -> Windows and verify LTR / RTL DOM-to-visual order + keyboard maximize trigger
      const settingsFocused = await page.locator('[data-app-id="settings"][data-focused="true"]').count();
      if (!settingsFocused) await page.click('[data-dock-app="settings"]');
      await page.click('nav[aria-label="Settings sections"] button:has-text("Windows")');

      const tabOrder = {};
      for (const style of ['mac', 'windows', 'minimal']) {
        await page.click('[data-window-style-card="' + style + '"]');
        await page.waitForTimeout(90);
        for (const dir of ['ltr', 'rtl']) {
          await page.evaluate((d) => document.documentElement.setAttribute('dir', d), dir);
          await page.waitForTimeout(40);
          tabOrder[style + '_' + dir] = await page.evaluate((d) => {
            const btns = Array.from(document.querySelectorAll('[data-app-id="settings"] [data-window-chrome] button'));
            const xs = btns.map((b) => Math.round(b.getBoundingClientRect().left));
            return d === 'ltr'
              ? xs.every((v, i) => i === 0 || v >= xs[i - 1] - 1)
              : xs.every((v, i) => i === 0 || v <= xs[i - 1] + 1);
          }, dir);
        }
        await page.evaluate(() => document.documentElement.setAttribute('dir', 'ltr'));

        // Keyboard focus & Enter trigger on maximize/zoom chrome button
        const zoomCtrl = page.locator('[data-app-id="settings"] [data-chrome-action="zoom"], [data-app-id="settings"] [data-chrome-action="maximize"]');
        await zoomCtrl.focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(100);
        const restoredLbl = await page.locator('[data-app-id="settings"] [data-chrome-action="zoom"], [data-app-id="settings"] [data-chrome-action="maximize"]').getAttribute('aria-label');
        tabOrder[style + '_kbdToggle'] = Boolean(restoredLbl && restoredLbl.startsWith('Restore'));
        await page.keyboard.press('Enter');
        await page.waitForTimeout(100);
      }

      return 'SOREN_P35_JSON:' + JSON.stringify({
        dblExpanded: duringDbl.width > beforeDbl.width && duringDbl.height > beforeDbl.height,
        dblRestored: Math.abs(afterDbl.width - beforeDbl.width) <= 2,
        midDragOk,
        tabOrder,
      });
    }`);

    assert.equal(res.dblExpanded, true, 'Double-click titlebar did not expand');
    assert.equal(res.dblRestored, true, 'Second double-click did not restore');
    assert.equal(res.midDragOk, true, 'Mid-drag style change failed');
    for (const [k, v] of Object.entries(res.tabOrder)) {
      assert.equal(v, true, `Failed order/keyboard check: ${k}`);
    }

    assertNoFatalConsoleErrors();
    console.log('[SCRIPT 3: DOUBLE-CLICK, MID-DRAG, RTL & KEYBOARD PASSED]');
    console.log(JSON.stringify(res, null, 2));
  } finally {
    cleanupBrowser();
  }
}

main();
