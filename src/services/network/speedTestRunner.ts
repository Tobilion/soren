import { err, ok, type Result } from '@/contract';
import { getMockControls } from '@/services/mockControls/mockControls.store';
import type { NetworkLogEntry, SpeedResult, SpeedTestProgress } from './network.types';
import { lagosSampleForTime, type PersistedNetworkData } from './networkSeed';

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeMockSpeedTest(params: {
  timestamp: number;
  tick: number;
  data: PersistedNetworkData;
  onProgress?: (progress: SpeedTestProgress) => void;
  saveData: (next: PersistedNetworkData) => Promise<void>;
}): Promise<Result<SpeedResult>> {
  const { timestamp: ts, tick, data, onProgress, saveData } = params;
  const controls = getMockControls();

  if (controls.networkPulseMode === 'denied') {
    return err({
      code: 'DENIED',
      message: 'Network measurement denied by policy.',
      retryable: false,
    });
  }

  if (
    controls.breakNetwork ||
    controls.networkPulseMode === 'offline' ||
    controls.networkTestFault === 'fail-test'
  ) {
    onProgress?.({ phase: 'latency', percent: 15, currentMbps: 0 });
    await waitMs(120);
    onProgress?.({ phase: 'failed', percent: 15, currentMbps: 0 });

    const failedResult: SpeedResult = {
      id: `spd-fail-${ts}`,
      timestamp: ts,
      status: 'failed',
      downMbps: null,
      upMbps: null,
      latencyMs: null,
      jitterMs: null,
      lossPct: null,
      failedPhase: 'download',
      errorMessage: controls.breakNetwork
        ? 'Speed test aborted: connection broken across probe targets.'
        : 'Speed test failed: measurement server unreachable.',
    };

    const logEntry: NetworkLogEntry = {
      id: `log-${failedResult.id}`,
      timestamp: ts,
      kind: 'speedtest-failed',
      title: 'Speed test failed',
      detail: failedResult.errorMessage ?? 'Speed test socket timed out',
      downMbps: null,
      upMbps: null,
      latencyMs: null,
      lossPct: null,
    };
    await saveData({
      ...data,
      logs: [logEntry, ...data.logs].slice(0, 100),
    });
    return ok(failedResult);
  }

  const base = lagosSampleForTime(ts, tick + 3);
  const effectiveDown = controls.networkPulseMode === 'slow' ? 6.4 : base.downMbps;
  const effectiveUp = controls.networkPulseMode === 'slow' ? 1.8 : base.upMbps;
  const effectiveLat = controls.networkPulseMode === 'slow' ? 215 : base.latencyMs;
  const effectiveLoss = controls.networkPulseMode === 'slow' ? 4.2 : base.lossPct;

  onProgress?.({
    phase: 'latency',
    percent: 20,
    currentMbps: 0,
    latencyMs: effectiveLat,
  });
  await waitMs(110);

  onProgress?.({
    phase: 'download',
    percent: 55,
    currentMbps: Number((effectiveDown * 0.85).toFixed(1)),
    latencyMs: effectiveLat,
  });
  await waitMs(140);

  if (controls.networkTestFault === 'partial-upload') {
    onProgress?.({
      phase: 'upload',
      percent: 82,
      currentMbps: effectiveDown,
      latencyMs: effectiveLat,
    });
    await waitMs(110);

    const partial: SpeedResult = {
      id: `spd-part-${ts}`,
      timestamp: ts,
      status: 'partial',
      downMbps: effectiveDown,
      upMbps: null,
      latencyMs: effectiveLat,
      jitterMs: Math.max(2, Math.round(effectiveLat * 0.14)),
      lossPct: effectiveLoss,
      failedPhase: 'upload',
      errorMessage: 'Upload socket timed out after download completed.',
    };
    const logEntry: NetworkLogEntry = {
      id: `log-${partial.id}`,
      timestamp: ts,
      kind: 'speedtest-partial',
      title: 'Partial speed test (upload failed)',
      detail: `Download ${effectiveDown} Mbps OK · Upload failed · ${effectiveLat} ms`,
      downMbps: effectiveDown,
      upMbps: null,
      latencyMs: effectiveLat,
      lossPct: effectiveLoss,
    };
    await saveData({
      ...data,
      historyPoints: [
        ...data.historyPoints,
        { ...base, downMbps: effectiveDown, latencyMs: effectiveLat, lossPct: effectiveLoss },
      ].slice(-180),
      logs: [logEntry, ...data.logs].slice(0, 100),
      usedDataGb: Number((data.usedDataGb + 0.08).toFixed(2)),
    });
    onProgress?.({
      phase: 'complete',
      percent: 100,
      currentMbps: effectiveDown,
      latencyMs: effectiveLat,
    });
    return ok(partial);
  }

  onProgress?.({
    phase: 'upload',
    percent: 88,
    currentMbps: effectiveUp,
    latencyMs: effectiveLat,
  });
  await waitMs(110);

  onProgress?.({
    phase: 'complete',
    percent: 100,
    currentMbps: effectiveDown,
    latencyMs: effectiveLat,
  });

  const completeResult: SpeedResult = {
    id: `spd-${ts}`,
    timestamp: ts,
    status: 'complete',
    downMbps: effectiveDown,
    upMbps: effectiveUp,
    latencyMs: effectiveLat,
    jitterMs: Math.max(2, Math.round(effectiveLat * 0.12)),
    lossPct: effectiveLoss,
  };

  const logEntry: NetworkLogEntry = {
    id: `log-${completeResult.id}`,
    timestamp: ts,
    kind: 'speedtest',
    title: 'Speed test completed',
    detail: `${effectiveDown} Mbps down · ${effectiveUp} Mbps up · ${effectiveLat} ms · ${effectiveLoss}% loss`,
    downMbps: effectiveDown,
    upMbps: effectiveUp,
    latencyMs: effectiveLat,
    lossPct: effectiveLoss,
  };

  await saveData({
    ...data,
    historyPoints: [
      ...data.historyPoints,
      {
        timestamp: ts,
        downMbps: effectiveDown,
        upMbps: effectiveUp,
        latencyMs: effectiveLat,
        lossPct: effectiveLoss,
        ok: true,
      },
    ].slice(-180),
    logs: [logEntry, ...data.logs].slice(0, 100),
    usedDataGb: Number((data.usedDataGb + 0.14).toFixed(2)),
  });

  return ok(completeResult);
}
