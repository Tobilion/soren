import assert from 'node:assert/strict';
import {
  assertNoFatalConsoleErrors,
  cleanupBrowser,
  openSoren,
  runCode,
} from './_chromeHelper.mjs';

try {
  openSoren(1280, 800);

  const result = runCode(`async (page) => {
    const ok = (value) => ({ ok: true, value });
    const err = (error) => ({ ok: false, error });

    const out = await page.evaluate(async () => {
      const { setServices } = await import('/src/services/index.ts');
      const { interpretConsoleInput } = await import('/src/core/commandMatcher.ts');
      const stubOutage = {
        id: 'stub-outage-1',
        startMs: 1760000000000,
        endMs: 1760000060000,
        durationMs: 60000,
        cause: 'unknown',
        targetsFailed: ['cf', 'google'],
      };
      const stubFail = {
        id: 'stub-fail-1',
        timestamp: 1760000120000,
        status: 'failed',
        downMbps: null,
        upMbps: null,
        latencyMs: null,
        jitterMs: null,
        lossPct: null,
        failedPhase: 'download',
        errorMessage: 'Stubbed ISP timeout',
      };
      const stubNet = {
        subscribePulse: (cb) => { cb({ ok: true, value: { latencyMs: 19, downMbps: 420, status: 'active', timestamp: 1 } }); return () => {}; },
        subscribeStateChange: () => () => {},
        getLatest: async () => ({ ok: true, value: { latencyMs: 19, downMbps: 420, status: 'active', timestamp: 1 } }),
        runSpeedTest: async () => ({ ok: true, value: stubFail }),
        getHistory: async (range) => ({ ok: true, value: { range, points: [], p50LatencyMs: 19, p95LatencyMs: 25, uptimeDays: [], usedDataGb: 1 } }),
        getOutages: async () => ({ ok: true, value: [stubOutage] }),
        getLog: async () => ({ ok: true, value: [{ id: 'stub-log-1', timestamp: 1760000120000, kind: 'speedtest-failed', title: 'Speed test failed', detail: 'Stubbed ISP timeout' }] }),
        getSettings: async () => ({ ok: true, value: { probeIntervalSec: 5, planDownMbps: 500, planUpMbps: 150, latencyWarnMs: 80, lossWarnPct: 1, monthlyDataCapGb: 1000 } }),
        setSettings: async (p) => ({ ok: true, value: { probeIntervalSec: 5, planDownMbps: 500, planUpMbps: 150, latencyWarnMs: 80, lossWarnPct: 1, monthlyDataCapGb: 1000, ...p } }),
      };
      const stubConsole = {
        interpret: async (text) => ({ ok: true, value: interpretConsoleInput(text) }),
        run: (_plan, onEvent) => {
          onEvent?.({ type: 'error', message: 'Blocked by DENIED console stub' });
          return {
            cancel: () => {},
            done: Promise.resolve({ ok: false, error: { code: 'DENIED', message: 'Blocked by DENIED console stub', retryable: false } }),
          };
        },
        createCheckpoint: async (project) => ({ ok: true, value: { id: 'ckpt-stub', project, createdAt: 1, label: 'Stub' } }),
        getProjects: () => [],
        getHistory: async () => ({ ok: true, value: [] }),
        togglePinHistory: async () => ({ ok: true, value: [] }),
        clearHistory: async () => ({ ok: true, value: undefined }),
      };
      setServices({ network: stubNet, networkPulse: stubNet, console: stubConsole });
      return true;
    });

    await page.locator('button[data-dock-app="network"]').click();
    await page.getByTestId('network-window').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(250);
    const networkInitialText = await page.getByTestId('network-window').innerText();
    await page.getByTestId('run-speed-test-btn').click();
    await page.getByTestId('network-failed-test-banner').waitFor({ state: 'visible', timeout: 4000 });
    const failedBanner = await page.getByTestId('network-failed-test-banner').innerText();
    await page.getByTestId('network-tab-outages').click();
    await page.waitForTimeout(200);
    const outagesText = await page.getByTestId('network-window').innerText();

    await page.locator('button[data-dock-app="console"]').click();
    await page.getByTestId('console-window').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('console-command-input').fill('git status');
    await page.getByTestId('console-interpret-btn').click();
    await page.getByTestId('console-low-run-btn').click();
    await page.getByTestId('console-run-blocked').waitFor({ state: 'visible', timeout: 4000 });
    const consoleBlockedText = await page.getByTestId('console-run-blocked').innerText();

    return 'SOREN_P35_JSON:' + JSON.stringify({
      swapped: out,
      hasFixedSpeed: networkInitialText.includes('420.0'),
      hasFixedLatency: networkInitialText.includes('19'),
      failedBanner,
      hasStubOutage: outagesText.includes('unknown') && outagesText.includes('1m'),
      consoleBlockedText,
    });
  }`);

  assert.equal(result.swapped, true);
  assert.equal(result.hasFixedSpeed, true);
  assert.equal(result.hasFixedLatency, true);
  assert.ok(result.failedBanner.includes('Stubbed ISP timeout'));
  assert.equal(result.hasStubOutage, true);
  assert.ok(result.consoleBlockedText.includes('Blocked'));
  assert.ok(result.consoleBlockedText.includes('Denied') || result.consoleBlockedText.includes('DENIED console stub'));
  assertNoFatalConsoleErrors();

  console.log('chrome-phase5-stub-swap PASS:', JSON.stringify(result));
} finally {
  cleanupBrowser();
}
