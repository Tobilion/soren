import {
  err,
  ok,
  type NetworkPulseSample,
  type Result,
  type StorageService,
} from '@/contract';
import { nowMs } from '@/core/clock';
import { STORAGE_KEYS } from '@/core/storage';
import { getMockControls, useMockControlsStore } from '@/services/mockControls/mockControls.store';
import type {
  NetworkHistorySnapshot,
  NetworkLogEntry,
  NetworkLogFilter,
  NetworkOutage,
  NetworkRange,
  NetworkService,
  NetworkSettings,
  SpeedResult,
  SpeedTestProgress,
} from './network.types';
import {
  buildSeedNetworkData,
  buildUptimeDays,
  DEFAULT_NETWORK_SETTINGS,
  lagosSampleForTime,
  type PersistedNetworkData,
} from './networkSeed';
import {
  createOutageTrackerState,
  stepOutageState,
  type OutageTrackerState,
} from './outageTracker';
import { executeMockSpeedTest } from './speedTestRunner';

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function percentile(values: number[], pct: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * pct));
  return sorted[idx];
}

export class MockNetworkService implements NetworkService {
  private readonly getStorage: () => StorageService;
  private tick = 0;
  private cachedData: PersistedNetworkData | null = null;
  private cachedSettings: NetworkSettings | null = null;
  private outageTracker: OutageTrackerState = createOutageTrackerState();
  private pulseSubscribers = new Set<(result: Result<NetworkPulseSample>) => void>();
  private stateSubscribers = new Set<() => void>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private controlsUnsub: (() => void) | null = null;

  constructor(getStorage: () => StorageService) {
    this.getStorage = getStorage;
  }

  private async ensureData(): Promise<PersistedNetworkData> {
    if (this.cachedData) return this.cachedData;
    const res = await this.getStorage().get<PersistedNetworkData>(STORAGE_KEYS.NETWORK_DATA);
    if (res.ok && res.value && Array.isArray(res.value.historyPoints)) {
      this.cachedData = res.value;
      return res.value;
    }
    const seed = buildSeedNetworkData(nowMs());
    this.cachedData = seed;
    await this.getStorage().set(STORAGE_KEYS.NETWORK_DATA, seed);
    return seed;
  }

  private saveData = async (next: PersistedNetworkData): Promise<void> => {
    this.cachedData = next;
    await this.getStorage().set(STORAGE_KEYS.NETWORK_DATA, next);
    for (const cb of this.stateSubscribers) cb();
  };

  private buildPulseSample(): Result<NetworkPulseSample> {
    const controls = getMockControls();
    const ts = nowMs();
    this.tick += 1;

    if (controls.networkPulseMode === 'denied') {
      return err({
        code: 'DENIED',
        message: 'Network probe permission denied.',
        retryable: false,
      });
    }

    const broken = controls.breakNetwork || controls.networkPulseMode === 'offline';
    const step = stepOutageState(this.outageTracker, {
      timestampMs: ts,
      targets: [
        { target: 'cloudflare-1.1.1.1', ok: !broken },
        { target: 'google-8.8.8.8', ok: !broken },
        { target: 'lagos-ixp', ok: !broken },
      ],
    });
    this.outageTracker = step.state;

    if (step.openedOutage && this.cachedData) {
      const opened = step.openedOutage;
      const logEntry: NetworkLogEntry = {
        id: `log-out-${opened.id}`,
        timestamp: opened.startMs,
        kind: 'outage',
        title: 'Connection outage (unknown cause)',
        detail: `Failed probes across ${opened.targetsFailed.join(', ')}`,
      };
      void this.saveData({
        ...this.cachedData,
        outages: [opened, ...this.cachedData.outages].slice(0, 60),
        logs: [logEntry, ...this.cachedData.logs].slice(0, 100),
      });
    } else if (step.closedOutage && this.cachedData) {
      const closed = step.closedOutage;
      void this.saveData({
        ...this.cachedData,
        outages: this.cachedData.outages.map((o) => (o.id === closed.id ? closed : o)),
      });
    }

    if (broken) {
      return err({
        code: 'OFFLINE',
        message: controls.breakNetwork
          ? 'Network broken (Developer switch active).'
          : 'No active internet connection detected.',
        retryable: true,
      });
    }

    if (controls.networkPulseMode === 'slow') {
      const wave = Math.round(Math.sin(this.tick * 0.7) * 40);
      return ok({
        latencyMs: 210 + wave,
        downMbps: 6.4,
        status: 'degraded',
        timestamp: ts,
      });
    }

    const base = lagosSampleForTime(ts, this.tick);
    const degraded =
      base.latencyMs >
        (this.cachedSettings?.latencyWarnMs ?? DEFAULT_NETWORK_SETTINGS.latencyWarnMs) ||
      base.lossPct > (this.cachedSettings?.lossWarnPct ?? DEFAULT_NETWORK_SETTINGS.lossWarnPct);

    return ok({
      latencyMs: base.latencyMs,
      downMbps: base.downMbps,
      status: degraded ? 'degraded' : 'active',
      timestamp: ts,
    });
  }

  private startPollingIfNeeded(): void {
    if (this.pollTimer !== null) return;
    const intervalMs =
      (this.cachedSettings?.probeIntervalSec ?? DEFAULT_NETWORK_SETTINGS.probeIntervalSec) * 1000;
    this.pollTimer = setInterval(() => {
      const sample = this.buildPulseSample();
      for (const cb of this.pulseSubscribers) cb(sample);
    }, Math.max(1000, intervalMs));

    if (!this.controlsUnsub) {
      let prevBroken = getMockControls().breakNetwork;
      let prevPulse = getMockControls().networkPulseMode;
      let prevFault = getMockControls().networkTestFault;
      this.controlsUnsub = useMockControlsStore.subscribe((state) => {
        if (
          state.breakNetwork !== prevBroken ||
          state.networkPulseMode !== prevPulse ||
          state.networkTestFault !== prevFault
        ) {
          prevBroken = state.breakNetwork;
          prevPulse = state.networkPulseMode;
          prevFault = state.networkTestFault;
          const sample = this.buildPulseSample();
          for (const cb of this.pulseSubscribers) cb(sample);
          for (const cb of this.stateSubscribers) cb();
        }
      });
    }
  }

  private stopPollingIfIdle(): void {
    if (this.pulseSubscribers.size === 0 && this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (
      this.pulseSubscribers.size === 0 &&
      this.stateSubscribers.size === 0 &&
      this.controlsUnsub
    ) {
      this.controlsUnsub();
      this.controlsUnsub = null;
    }
  }

  async getLatest(): Promise<Result<NetworkPulseSample>> {
    await this.ensureData();
    return this.buildPulseSample();
  }

  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void {
    this.pulseSubscribers.add(onSample);
    void this.ensureData().then(() => {
      if (this.pulseSubscribers.has(onSample)) {
        onSample(this.buildPulseSample());
      }
    });
    this.startPollingIfNeeded();
    return () => {
      this.pulseSubscribers.delete(onSample);
      this.stopPollingIfIdle();
    };
  }

  subscribeStateChange(onChange: () => void): () => void {
    this.stateSubscribers.add(onChange);
    return () => {
      this.stateSubscribers.delete(onChange);
      this.stopPollingIfIdle();
    };
  }

  async runSpeedTest(
    onProgress?: (progress: SpeedTestProgress) => void,
  ): Promise<Result<SpeedResult>> {
    const data = await this.ensureData();
    return executeMockSpeedTest({
      timestamp: nowMs(),
      tick: this.tick,
      data,
      onProgress,
      saveData: this.saveData,
    });
  }

  async getHistory(range: NetworkRange): Promise<Result<NetworkHistorySnapshot>> {
    const controls = getMockControls();
    if (controls.networkTestFault === 'loading') await waitMs(450);
    if (controls.networkTestFault === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Could not read network history (mock error fault).',
        retryable: true,
      });
    }
    if (controls.networkTestFault === 'empty') {
      return ok({
        range,
        points: [],
        p50LatencyMs: 0,
        p95LatencyMs: 0,
        uptimeDays: [],
        usedDataGb: 0,
      });
    }

    const data = await this.ensureData();
    const now = nowMs();
    const spanMs =
      range === '24h' ? 86_400_000 : range === '7d' ? 7 * 86_400_000 : 30 * 86_400_000;
    const cutoff = now - spanMs;
    const points = data.historyPoints.filter((p) => p.timestamp >= cutoff);
    const latencies = points.map((p) => p.latencyMs);

    return ok({
      range,
      points,
      p50LatencyMs: percentile(latencies, 0.5),
      p95LatencyMs: percentile(latencies, 0.95),
      uptimeDays: buildUptimeDays(data.outages, now, 30),
      usedDataGb: data.usedDataGb,
    });
  }

  async getOutages(range: NetworkRange): Promise<Result<NetworkOutage[]>> {
    const controls = getMockControls();
    if (controls.networkTestFault === 'empty') return ok([]);
    if (controls.networkTestFault === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Outage timeline unavailable (mock fault).',
        retryable: true,
      });
    }
    const data = await this.ensureData();
    const now = nowMs();
    const spanMs =
      range === '24h' ? 86_400_000 : range === '7d' ? 7 * 86_400_000 : 30 * 86_400_000;
    const cutoff = now - spanMs;
    return ok(data.outages.filter((o) => (o.endMs ?? now) >= cutoff));
  }

  async getLog(filter: NetworkLogFilter = 'all'): Promise<Result<NetworkLogEntry[]>> {
    const controls = getMockControls();
    if (controls.networkTestFault === 'empty') return ok([]);
    if (controls.networkTestFault === 'error') {
      return err({
        code: 'UNKNOWN',
        message: 'Network log unavailable (mock fault).',
        retryable: true,
      });
    }
    const data = await this.ensureData();
    const logs = data.logs.filter((entry) => {
      if (filter === 'all') return true;
      if (filter === 'tests') {
        return entry.kind === 'speedtest' || entry.kind === 'speedtest-partial';
      }
      if (filter === 'failed') {
        return entry.kind === 'speedtest-failed' || entry.kind === 'speedtest-partial';
      }
      return entry.kind === 'outage';
    });
    return ok(logs);
  }

  async getSettings(): Promise<Result<NetworkSettings>> {
    if (this.cachedSettings) return ok(this.cachedSettings);
    const res = await this.getStorage().get<NetworkSettings>(STORAGE_KEYS.NETWORK_SETTINGS);
    if (res.ok && res.value) {
      this.cachedSettings = { ...DEFAULT_NETWORK_SETTINGS, ...res.value };
      return ok(this.cachedSettings);
    }
    this.cachedSettings = { ...DEFAULT_NETWORK_SETTINGS };
    return ok(this.cachedSettings);
  }

  async setSettings(patch: Partial<NetworkSettings>): Promise<Result<NetworkSettings>> {
    const current = await this.getSettings();
    const base = current.ok ? current.value : DEFAULT_NETWORK_SETTINGS;
    const next: NetworkSettings = {
      probeIntervalSec: Math.max(
        1,
        Math.min(60, Number(patch.probeIntervalSec ?? base.probeIntervalSec)),
      ),
      planDownMbps: Math.max(
        1,
        Math.min(10_000, Number(patch.planDownMbps ?? base.planDownMbps)),
      ),
      planUpMbps: Math.max(1, Math.min(10_000, Number(patch.planUpMbps ?? base.planUpMbps))),
      latencyWarnMs: Math.max(
        20,
        Math.min(1000, Number(patch.latencyWarnMs ?? base.latencyWarnMs)),
      ),
      lossWarnPct: Math.max(0.1, Math.min(25, Number(patch.lossWarnPct ?? base.lossWarnPct))),
      monthlyDataCapGb: Math.max(
        10,
        Math.min(5000, Number(patch.monthlyDataCapGb ?? base.monthlyDataCapGb)),
      ),
    };
    this.cachedSettings = next;
    await this.getStorage().set(STORAGE_KEYS.NETWORK_SETTINGS, next);
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
      this.startPollingIfNeeded();
    }
    for (const cb of this.stateSubscribers) cb();
    return ok(next);
  }
}
