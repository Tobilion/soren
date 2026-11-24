export interface FormattedSpeed {
  value: string;
  unit: 'kbps' | 'Mbps' | 'Gbps';
  formatted: string;
}

/**
 * Auto-adapts kbps / Mbps / Gbps cleanly:
 * - < 999 kbps stays kbps (e.g. 998 kbps)
 * - 999 kbps..998.999 Mbps becomes Mbps (999 kbps -> 1.0 Mbps)
 * - >= 999 Mbps becomes Gbps (999 Mbps -> 1.0 Gbps)
 */
export function formatSpeedKbps(kbps: number): FormattedSpeed {
  const safe = Math.max(0, kbps);
  if (safe >= 999_000) {
    const gbps = safe / 1_000_000;
    const value = gbps.toFixed(gbps >= 10 ? 1 : gbps >= 1 ? 1 : 1);
    return { value, unit: 'Gbps', formatted: `${value} Gbps` };
  }
  if (safe >= 999) {
    const mbps = safe / 1_000;
    const value = mbps.toFixed(1);
    return { value, unit: 'Mbps', formatted: `${value} Mbps` };
  }
  const value = String(Math.round(safe));
  return { value, unit: 'kbps', formatted: `${value} kbps` };
}

export function formatSpeedMbps(mbps: number): FormattedSpeed {
  return formatSpeedKbps(Math.max(0, mbps) * 1000);
}

export function computePlanProgressPct(downMbps: number | null, planDownMbps: number): number {
  if (downMbps === null || planDownMbps <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((downMbps / planDownMbps) * 100)));
}

export interface HealthFactor {
  id: 'download' | 'latency' | 'loss' | 'upload';
  label: string;
  points: number;
  maxPoints: number;
  detail: string;
}

export interface HealthScoreBreakdown {
  score: number;
  statusLabel: 'Optimal' | 'Fair' | 'Degraded' | 'Offline';
  factors: HealthFactor[];
}

export function computeHealthScore(metrics: {
  downMbps: number | null;
  upMbps: number | null;
  latencyMs: number | null;
  lossPct: number | null;
  offline?: boolean;
}): HealthScoreBreakdown {
  if (metrics.offline || metrics.latencyMs === null || metrics.downMbps === null) {
    return {
      score: 0,
      statusLabel: 'Offline',
      factors: [
        { id: 'download', label: 'Download', points: 0, maxPoints: 35, detail: 'No reachable link' },
        { id: 'latency', label: 'Latency', points: 0, maxPoints: 30, detail: 'No probe reply' },
        { id: 'loss', label: 'Packet Loss', points: 0, maxPoints: 25, detail: '100% unreachable' },
        { id: 'upload', label: 'Upload', points: 0, maxPoints: 10, detail: 'Unavailable' },
      ],
    };
  }

  const downPts = Math.round(Math.min(1, metrics.downMbps / 65) * 35);
  const latencyPts = Math.round(
    Math.max(0, Math.min(1, (220 - metrics.latencyMs) / 180)) * 30,
  );
  const loss = metrics.lossPct ?? 0;
  const lossPts = Math.round(Math.max(0, Math.min(1, (6 - loss) / 6)) * 25);
  const up = metrics.upMbps ?? 0;
  const uploadPts = Math.round(Math.min(1, up / 20) * 10);
  const score = Math.max(0, Math.min(100, downPts + latencyPts + lossPts + uploadPts));

  const statusLabel: HealthScoreBreakdown['statusLabel'] =
    score >= 80 ? 'Optimal' : score >= 55 ? 'Fair' : 'Degraded';

  return {
    score,
    statusLabel,
    factors: [
      {
        id: 'download',
        label: 'Download throughput',
        points: downPts,
        maxPoints: 35,
        detail: `${metrics.downMbps.toFixed(1)} Mbps`,
      },
      {
        id: 'latency',
        label: 'Round-trip latency',
        points: latencyPts,
        maxPoints: 30,
        detail: `${Math.round(metrics.latencyMs)} ms`,
      },
      {
        id: 'loss',
        label: 'Packet loss stability',
        points: lossPts,
        maxPoints: 25,
        detail: `${loss.toFixed(1)}% loss`,
      },
      {
        id: 'upload',
        label: 'Upload headroom',
        points: uploadPts,
        maxPoints: 10,
        detail: metrics.upMbps !== null ? `${metrics.upMbps.toFixed(1)} Mbps` : 'Failed',
      },
    ],
  };
}

export interface SuitabilityAssessment {
  id: 'gaming' | 'streaming';
  label: string;
  tier: 'ok' | 'warn' | 'danger';
  verdict: string;
  rule: string;
}

export function evaluateSuitability(metrics: {
  downMbps: number | null;
  latencyMs: number | null;
  lossPct: number | null;
  offline?: boolean;
}): SuitabilityAssessment[] {
  if (metrics.offline || metrics.latencyMs === null || metrics.downMbps === null) {
    return [
      {
        id: 'gaming',
        label: 'Gaming',
        tier: 'danger',
        verdict: 'Unavailable',
        rule: '<= 60 ms latency & <= 1% loss',
      },
      {
        id: 'streaming',
        label: 'Streaming',
        tier: 'danger',
        verdict: 'Unavailable',
        rule: '>= 25 Mbps down & <= 2% loss',
      },
    ];
  }

  const loss = metrics.lossPct ?? 0;
  const gamingTier: SuitabilityAssessment['tier'] =
    metrics.latencyMs <= 60 && loss <= 1
      ? 'ok'
      : metrics.latencyMs <= 120 && loss <= 3
        ? 'warn'
        : 'danger';

  const streamingTier: SuitabilityAssessment['tier'] =
    metrics.downMbps >= 25 && loss <= 2
      ? 'ok'
      : metrics.downMbps >= 5 && loss <= 5
        ? 'warn'
        : 'danger';

  return [
    {
      id: 'gaming',
      label: 'Gaming',
      tier: gamingTier,
      verdict: gamingTier === 'ok' ? 'Good' : gamingTier === 'warn' ? 'Playable' : 'High lag',
      rule: '<= 60 ms & <= 1% loss',
    },
    {
      id: 'streaming',
      label: 'Streaming',
      tier: streamingTier,
      verdict: streamingTier === 'ok' ? '4K Ready' : streamingTier === 'warn' ? '720p' : 'Buffering',
      rule: '>= 25 Mbps & <= 2% loss',
    },
  ];
}

export function formatDurationCompact(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) return remSecs > 0 ? `${mins}m ${remSecs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}
