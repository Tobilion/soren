// Perf-only suite: NetworkService stub swap with server-rendered UI (Phase 6e, item 7).
// Kept out of the default suite because its dynamic UI imports can time out under
// parallel full-suite load; assertions and timeout are unchanged.

import { beforeEach, describe, expect, it } from 'vitest';
import { ok } from '@/contract';
import { getServices, resetServices, setServices } from '@/services';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type { NetworkService } from '@/services/network/network.types';
import { suspendNetworkModule } from '../networkRuntime';

describe('Phase 5 Network stub swap (perf suite)', () => {
  beforeEach(() => {
    resetServices();
    useMockControlsStore.getState().resetAll();
    suspendNetworkModule();
  });

  it('supports a 20-line NetworkService stub swap via setServices with zero UI changes', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { MeasureTab } = await import('../MeasureTab');
    const { OutagesTab } = await import('../OutagesTab');
    const { LogTab } = await import('../LogTab');
    const stubOutage = { id: 'out-stub-1', startMs: 1_760_000_000_000, endMs: 1_760_000_060_000, durationMs: 60_000, cause: 'unknown' as const, targetsFailed: ['cf', 'google'] };
    const stubFail = { id: 'stub-fail', timestamp: 1_760_000_120_000, status: 'failed' as const, downMbps: null, upMbps: null, latencyMs: null, jitterMs: null, lossPct: null, failedPhase: 'download' as const, errorMessage: 'Stub probe timed out' };
    const stubSettings = { probeIntervalSec: 5, planDownMbps: 500, planUpMbps: 150, latencyWarnMs: 80, lossWarnPct: 1, monthlyDataCapGb: 1000 };
    const stub: NetworkService = {
      subscribePulse: (cb) => { cb(ok({ latencyMs: 19, downMbps: 420, status: 'active', timestamp: 1 })); return () => {}; },
      subscribeStateChange: () => () => {},
      getLatest: async () => ok({ latencyMs: 19, downMbps: 420, status: 'active', timestamp: 1 }),
      runSpeedTest: async () => ok(stubFail),
      getHistory: async (range) => ok({ range, points: [], p50LatencyMs: 19, p95LatencyMs: 25, uptimeDays: [], usedDataGb: 1 }),
      getOutages: async () => ok([stubOutage]),
      getLog: async () => ok([{ id: 'log-stub-1', timestamp: 1_760_000_120_000, kind: 'speedtest-failed', title: 'Speed test failed', detail: 'Stub probe timed out', downMbps: null, upMbps: null, latencyMs: null, lossPct: null }]),
      getSettings: async () => ok(stubSettings),
      setSettings: async (p) => ok({ ...stubSettings, ...p }),
    };

    setServices({ network: stub, networkPulse: stub });
    const svc = getServices().network;
    const [latest, speed, outages, log, settings] = await Promise.all([
      svc.getLatest(),
      svc.runSpeedTest(),
      svc.getOutages('30d'),
      svc.getLog('all'),
      svc.getSettings(),
    ]);
    expect(latest.ok && latest.value.downMbps).toBe(420);
    expect(speed.ok && speed.value.status).toBe('failed');
    expect(outages.ok && outages.value).toHaveLength(1);

    const measureHtml = renderToStaticMarkup(
      createElement(MeasureTab, {
        pulse: latest.ok ? latest.value : null,
        pulseError: null,
        lastTest: speed.ok ? speed.value : null,
        history24h: null,
        outages30d: outages.ok ? outages.value : [],
        settings: settings.ok ? settings.value : stubSettings,
        testing: false,
        progress: null,
        onRunTest: () => {},
        onOpenTab: () => {},
      }),
    );
    const outagesHtml = renderToStaticMarkup(
      createElement(OutagesTab, { range: '30d', onRangeChange: () => {}, outages: outages.ok ? outages.value : [] }),
    );
    const logHtml = renderToStaticMarkup(
      createElement(LogTab, { filter: 'all', onFilterChange: () => {}, entries: log.ok ? log.value : [] }),
    );

    expect(measureHtml).toContain('420.0');
    expect(measureHtml).toContain('19');
    expect(measureHtml).toContain('Stub probe timed out');
    expect(outagesHtml).toContain('unknown');
    expect(outagesHtml).toContain('1m');
    expect(logHtml).toContain('Stub probe timed out');
  }, 30000);
});
