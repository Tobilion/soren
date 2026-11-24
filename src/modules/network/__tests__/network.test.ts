import { beforeEach, describe, expect, it } from 'vitest';
import { ok } from '@/contract';
import { getServices, resetServices, setServices } from '@/services';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type { NetworkService } from '@/services/network/network.types';
import { createOutageTrackerState, stepOutageState } from '../logic/outageTracker';
import { computeHealthScore, evaluateSuitability, formatSpeedKbps, formatSpeedMbps } from '../logic/units';
import {
  getActiveNetworkSubscriptionCount,
  registerNetworkSubscription,
  suspendNetworkModule,
} from '../networkRuntime';

describe('Phase 5 Network logic & service', () => {
  beforeEach(() => {
    resetServices();
    useMockControlsStore.getState().resetAll();
    suspendNetworkModule();
  });

  it('auto-adapts units cleanly at kbps/Mbps/Gbps boundaries', () => {
    expect(formatSpeedKbps(450).formatted).toBe('450 kbps');
    expect(formatSpeedKbps(998).formatted).toBe('998 kbps');
    expect(formatSpeedKbps(999).formatted).toBe('1.0 Mbps');
    expect(formatSpeedMbps(86.4).formatted).toBe('86.4 Mbps');
    expect(formatSpeedMbps(998).formatted).toBe('998.0 Mbps');
    expect(formatSpeedMbps(999).formatted).toBe('1.0 Gbps');
  });

  it('computes explainable health breakdown and gaming/streaming suitability rules', () => {
    const healthy = computeHealthScore({
      downMbps: 86.4,
      upMbps: 24.1,
      latencyMs: 38,
      lossPct: 0.2,
    });
    expect(healthy.score).toBeGreaterThanOrEqual(85);
    expect(healthy.statusLabel).toBe('Optimal');
    expect(healthy.factors).toHaveLength(4);

    const suitGood = evaluateSuitability({ downMbps: 86.4, latencyMs: 38, lossPct: 0.2 });
    expect(suitGood.find((s) => s.id === 'gaming')?.tier).toBe('ok');
    expect(suitGood.find((s) => s.id === 'streaming')?.tier).toBe('ok');

    const suitLag = evaluateSuitability({ downMbps: 8, latencyMs: 145, lossPct: 4 });
    expect(suitLag.find((s) => s.id === 'gaming')?.tier).toBe('danger');
    expect(suitLag.find((s) => s.id === 'streaming')?.tier).toBe('warn');
  });

  it('outage state machine handles open, close hysteresis, flapping, and sleep clock gaps', () => {
    let state = createOutageTrackerState();

    // 1) Single-target failure must NOT open outage
    const singleTarget = stepOutageState(state, {
      timestampMs: 1000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: true },
      ],
    });
    state = singleTarget.state;
    expect(singleTarget.openedOutage).toBeNull();

    // 2) Flapping across >=2 targets (fail, pass, fail) must NOT open outage
    state = stepOutageState(state, {
      timestampMs: 4000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: false },
      ],
    }).state;
    expect(state.activeOutage).toBeNull();
    state = stepOutageState(state, {
      timestampMs: 7000,
      targets: [
        { target: 'cf', ok: true },
        { target: 'google', ok: true },
      ],
    }).state;
    expect(state.activeOutage).toBeNull();

    // 3) N=2 consecutive multi-target failures OPENS outage
    state = stepOutageState(state, {
      timestampMs: 10_000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: false },
      ],
    }).state;
    expect(state.activeOutage).toBeNull();
    const openedStep = stepOutageState(state, {
      timestampMs: 13_000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: false },
      ],
    });
    state = openedStep.state;
    expect(openedStep.openedOutage).not.toBeNull();
    expect(openedStep.openedOutage?.cause).toBe('unknown');

    // 4) Close requires hysteresis (M=2 healthy ticks); 1 tick must keep outage open
    const onePass = stepOutageState(state, {
      timestampMs: 16_000,
      targets: [
        { target: 'cf', ok: true },
        { target: 'google', ok: true },
      ],
    });
    state = onePass.state;
    expect(onePass.closedOutage).toBeNull();
    expect(state.activeOutage).not.toBeNull();

    // Second healthy tick closes outage cleanly
    const twoPass = stepOutageState(state, {
      timestampMs: 19_000,
      targets: [
        { target: 'cf', ok: true },
        { target: 'google', ok: true },
      ],
    });
    state = twoPass.state;
    expect(twoPass.closedOutage).not.toBeNull();
    expect(state.activeOutage).toBeNull();

    // 5) Clock gap / sleep (+20 min) must NOT create an outage even with failed targets on wake
    state = stepOutageState(state, {
      timestampMs: 22_000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: false },
      ],
    }).state;
    const wakeStep = stepOutageState(state, {
      timestampMs: 22_000 + 20 * 60_000,
      targets: [
        { target: 'cf', ok: false },
        { target: 'google', ok: false },
      ],
    });
    expect(wakeStep.ignoredClockGap).toBe(true);
    expect(wakeStep.openedOutage).toBeNull();
    expect(wakeStep.state.activeOutage).toBeNull();
  });

  it('keeps failed/partial speed tests separate from outages and responds to Break the network', async () => {
    const net = getServices().network;
    const initialOutages = await net.getOutages('30d');
    expect(initialOutages.ok).toBe(true);
    const baselineOutageCount = initialOutages.ok ? initialOutages.value.length : 0;

    // Failed speed test does NOT create an outage
    useMockControlsStore.getState().setNetworkTestFault('fail-test');
    const failTest = await net.runSpeedTest();
    expect(failTest.ok).toBe(true);
    if (failTest.ok) {
      expect(failTest.value.status).toBe('failed');
      expect(failTest.value.downMbps).toBeNull();
    }
    const afterFailOutages = await net.getOutages('30d');
    expect(afterFailOutages.ok && afterFailOutages.value.length).toBe(baselineOutageCount);

    // Partial speed test keeps download OK while upload is null
    useMockControlsStore.getState().setNetworkTestFault('partial-upload');
    const partial = await net.runSpeedTest();
    expect(partial.ok).toBe(true);
    if (partial.ok) {
      expect(partial.value.status).toBe('partial');
      expect(partial.value.downMbps).toBeGreaterThan(0);
      expect(partial.value.upMbps).toBeNull();
      expect(partial.value.failedPhase).toBe('upload');
    }

    // Break the network fails pulse & opens an outage after N probes
    useMockControlsStore.getState().setNetworkTestFault('normal');
    useMockControlsStore.getState().setBreakNetwork(true);
    const p1 = await net.getLatest();
    const p2 = await net.getLatest();
    expect(p1.ok).toBe(false);
    expect(p2.ok).toBe(false);
    const afterBreakOutages = await net.getOutages('30d');
    expect(afterBreakOutages.ok && afterBreakOutages.value.length).toBeGreaterThan(
      baselineOutageCount,
    );
  });

  it('suspends active pulse subscription on minimize/suspend (proven with test double)', () => {
    let activeSubscribers = 0;
    let unsubCalled = 0;

    const spyService: NetworkService = {
      subscribePulse: () => {
        activeSubscribers += 1;
        return () => {
          activeSubscribers -= 1;
          unsubCalled += 1;
        };
      },
      subscribeStateChange: () => () => {},
      getLatest: async () => ok({ latencyMs: 40, downMbps: 80, status: 'active', timestamp: 1 }),
      runSpeedTest: async () =>
        ok({
          id: 't',
          timestamp: 1,
          status: 'complete',
          downMbps: 80,
          upMbps: 20,
          latencyMs: 40,
          jitterMs: 4,
          lossPct: 0.1,
        }),
      getHistory: async (range) =>
        ok({ range, points: [], p50LatencyMs: 0, p95LatencyMs: 0, uptimeDays: [], usedDataGb: 0 }),
      getOutages: async () => ok([]),
      getLog: async () => ok([]),
      getSettings: async () =>
        ok({
          probeIntervalSec: 3,
          planDownMbps: 100,
          planUpMbps: 30,
          latencyWarnMs: 120,
          lossWarnPct: 2.5,
          monthlyDataCapGb: 300,
        }),
      setSettings: async () =>
        ok({
          probeIntervalSec: 3,
          planDownMbps: 100,
          planUpMbps: 30,
          latencyWarnMs: 120,
          lossWarnPct: 2.5,
          monthlyDataCapGb: 300,
        }),
    };

    registerNetworkSubscription(spyService, () => {}, () => {});
    expect(activeSubscribers).toBe(1);
    expect(getActiveNetworkSubscriptionCount()).toBe(1);

    suspendNetworkModule();
    expect(activeSubscribers).toBe(0);
    expect(unsubCalled).toBe(1);
    expect(getActiveNetworkSubscriptionCount()).toBe(0);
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
