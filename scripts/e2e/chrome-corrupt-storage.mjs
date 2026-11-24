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

    const results = {};
    for (const [label, rawValue] of [
      ['banana', '"banana"'],
      ['null', 'null'],
      ['style-null', '{"version":1,"style":null}'],
      ['number', '42'],
    ]) {
      results[label] = runCode(`async (page) => {
        await page.waitForSelector('[data-testid="soren-desktop"]', { timeout: 20000 });
        await page.evaluate((val) => {
          localStorage.removeItem('soren:notifications.v1');
          localStorage.setItem('soren:windows.v1', val);
        }, ${JSON.stringify(rawValue)});
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForSelector('[data-testid="soren-desktop"]', { timeout: 20000 });
        const toastOrNotif = await page
          .waitForFunction(
            () =>
              document.body.innerText.includes('Invalid window settings reset') ||
              JSON.parse(localStorage.getItem('soren:notifications.v1') || '{}')?.items?.[0]?.title ===
                'Invalid window settings reset',
            null,
            { timeout: 6000 },
          )
          .then(() => true)
          .catch(() => false);
        return 'SOREN_P35_JSON:' + JSON.stringify(
          await page.evaluate((ok) => ({
            rootStyle: document.documentElement.getAttribute('data-chrome-style'),
            toastVisible: document.body.innerText.includes('Invalid window settings reset'),
            notifRecorded:
              JSON.parse(localStorage.getItem('soren:notifications.v1') || '{}')?.items?.[0]?.title ===
              'Invalid window settings reset',
            ok,
          }), toastOrNotif)
        );
      }`);
      assert.equal(results[label].rootStyle, 'mac', `${label}: expected fallback to mac`);
      assert.equal(results[label].ok, true, `${label}: expected reset toast/notification; got ${JSON.stringify(results[label])}`);
    }

    assertNoFatalConsoleErrors();
    console.log('[SCRIPT 4: CORRUPT STORAGE FALLBACK PASSED]');
    console.log(JSON.stringify(results, null, 2));
  } finally {
    cleanupBrowser();
  }
}

main();
