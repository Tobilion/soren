import type {
  NetworkHistoryPoint,
  NetworkLogEntry,
  NetworkOutage,
  NetworkSettings,
  NetworkUptimeDay,
} from './network.types';

export const DEFAULT_NETWORK_SETTINGS: NetworkSettings = {
  probeIntervalSec: 3,
  planDownMbps: 120,
  planUpMbps: 35,
  latencyWarnMs: 120,
  lossWarnPct: 2.5,
  monthlyDataCapGb: 350,
};

export interface PersistedNetworkData {
  version: 1;
  historyPoints: NetworkHistoryPoint[];
  outages: NetworkOutage[];
  logs: NetworkLogEntry[];
  usedDataGb: number;
}

/**
 * Deterministic Lagos-range diurnal baseline:
 * - Off-peak (00:00–07:00): 68–90 Mbps, 32–52 ms
 * - Daytime (08:00–17:00): 38–78 Mbps, 38–95 ms
 * - Evening peak (18:00–23:00): 12–48 Mbps, 55–185 ms, occasional 0.5–4.5% loss
 */
export function lagosSampleForTime(timestampMs: number, tickOffset = 0): NetworkHistoryPoint {
  const d = new Date(timestampMs);
  const hour = d.getHours() + d.getMinutes() / 60;
  const wave = Math.sin(timestampMs / 1_800_000 + tickOffset * 0.65);
  const micro = Math.cos(timestampMs / 420_000 + tickOffset * 0.35);

  let baseDown: number;
  let baseUp: number;
  let baseLat: number;
  let baseLoss: number;

  if (hour >= 18 && hour <= 23) {
    baseDown = 28;
    baseUp = 9.5;
    baseLat = 115;
    baseLoss = 1.6;
  } else if (hour >= 8 && hour < 18) {
    baseDown = 62;
    baseUp = 18.5;
    baseLat = 56;
    baseLoss = 0.5;
  } else {
    baseDown = 82;
    baseUp = 24.5;
    baseLat = 38;
    baseLoss = 0.2;
  }

  const downMbps = Number(Math.max(5, Math.min(90, baseDown + wave * 12 + micro * 5)).toFixed(1));
  const upMbps = Number(Math.max(2, Math.min(34, baseUp + wave * 4 + micro * 2)).toFixed(1));
  const latencyMs = Math.round(
    Math.max(30, Math.min(250, baseLat - wave * 18 + Math.abs(micro) * 24)),
  );
  const lossPct = Number(
    Math.max(0, Math.min(8, baseLoss + (micro > 0.72 ? (micro - 0.72) * 14 : 0))).toFixed(1),
  );

  return {
    timestamp: timestampMs,
    downMbps,
    upMbps,
    latencyMs,
    lossPct,
    ok: true,
  };
}

export function buildSeedNetworkData(nowTimestamp: number): PersistedNetworkData {
  const hourMs = 3_600_000;
  const dayMs = 86_400_000;
  const historyPoints: NetworkHistoryPoint[] = [];

  // 72 points spanning 30d + dense last 24h
  for (let h = 24; h >= 1; h -= 1) {
    historyPoints.push(lagosSampleForTime(nowTimestamp - h * hourMs, h));
  }
  for (let d = 29; d >= 1; d -= 1) {
    historyPoints.unshift(lagosSampleForTime(nowTimestamp - d * dayMs, d));
  }
  historyPoints.sort((a, b) => a.timestamp - b.timestamp);

  const outages: NetworkOutage[] = [
    {
      id: 'out-seed-1',
      startMs: nowTimestamp - 2 * dayMs - 3 * hourMs,
      endMs: nowTimestamp - 2 * dayMs - 3 * hourMs + 14 * 60_000,
      durationMs: 14 * 60_000,
      cause: 'unknown',
      targetsFailed: ['cloudflare-1.1.1.1', 'google-8.8.8.8', 'lagos-ixp'],
    },
    {
      id: 'out-seed-2',
      startMs: nowTimestamp - 9 * dayMs - 5 * hourMs,
      endMs: nowTimestamp - 9 * dayMs - 5 * hourMs + 7 * 60_000,
      durationMs: 7 * 60_000,
      cause: 'unknown',
      targetsFailed: ['cloudflare-1.1.1.1', 'lagos-ixp'],
    },
    {
      id: 'out-seed-3',
      startMs: nowTimestamp - 19 * dayMs - 2 * hourMs,
      endMs: nowTimestamp - 19 * dayMs - 2 * hourMs + 22 * 60_000,
      durationMs: 22 * 60_000,
      cause: 'unknown',
      targetsFailed: ['cloudflare-1.1.1.1', 'google-8.8.8.8'],
    },
  ];

  const logs: NetworkLogEntry[] = [
    {
      id: 'log-seed-1',
      timestamp: nowTimestamp - 25 * 60_000,
      kind: 'speedtest',
      title: 'Speed test completed',
      detail: '86.4 Mbps down · 24.1 Mbps up · 38 ms · 0.2% loss',
      downMbps: 86.4,
      upMbps: 24.1,
      latencyMs: 38,
      lossPct: 0.2,
    },
    {
      id: 'log-seed-2',
      timestamp: nowTimestamp - 4 * hourMs,
      kind: 'speedtest-partial',
      title: 'Partial speed test (upload failed)',
      detail: 'Download 44.2 Mbps OK · Upload timed out · 68 ms',
      downMbps: 44.2,
      upMbps: null,
      latencyMs: 68,
      lossPct: 1.4,
    },
    {
      id: 'log-seed-3',
      timestamp: outages[0].startMs,
      kind: 'outage',
      title: 'Connection outage (unknown cause)',
      detail: 'Multi-target probe failure across 3 targets for 14m',
    },
    {
      id: 'log-seed-4',
      timestamp: nowTimestamp - 16 * hourMs,
      kind: 'speedtest-failed',
      title: 'Speed test failed',
      detail: 'Measurement socket aborted before download phase',
      downMbps: null,
      upMbps: null,
      latencyMs: null,
      lossPct: null,
    },
  ];

  return {
    version: 1,
    historyPoints,
    outages,
    logs,
    usedDataGb: 148.6,
  };
}

export function buildUptimeDays(
  outages: NetworkOutage[],
  nowTimestamp: number,
  days = 30,
): NetworkUptimeDay[] {
  const dayMs = 86_400_000;
  const result: NetworkUptimeDay[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dayStart = new Date(nowTimestamp - i * dayMs);
    dayStart.setHours(0, 0, 0, 0);
    const start = dayStart.getTime();
    const end = start + dayMs;
    const dateKey = `${dayStart.getFullYear()}-${String(dayStart.getMonth() + 1).padStart(2, '0')}-${String(dayStart.getDate()).padStart(2, '0')}`;

    let downtimeMs = 0;
    let outageCount = 0;
    for (const out of outages) {
      const outEnd = out.endMs ?? nowTimestamp;
      const overlapStart = Math.max(start, out.startMs);
      const overlapEnd = Math.min(end, outEnd);
      if (overlapEnd > overlapStart) {
        downtimeMs += overlapEnd - overlapStart;
        outageCount += 1;
      }
    }

    const uptimePct = Number(
      Math.max(0, Math.min(100, ((dayMs - downtimeMs) / dayMs) * 100)).toFixed(2),
    );
    const sample = lagosSampleForTime(start + 12 * 3_600_000, i);
    result.push({
      dateKey,
      uptimePct,
      outageCount,
      avgLatencyMs: sample.latencyMs,
    });
  }
  return result;
}
