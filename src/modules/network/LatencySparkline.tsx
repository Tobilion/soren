import React from 'react';
import type { NetworkHistoryPoint } from '@/services/network/network.types';

export interface LatencySparklineProps {
  points: NetworkHistoryPoint[];
  height?: number;
  idSuffix?: string;
}

export function LatencySparkline({
  points,
  height = 88,
  idSuffix = 'main',
}: LatencySparklineProps): React.ReactElement {
  const width = 360;
  const gradId = `soren-net-spark-${idSuffix}`;

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] text-xs text-[var(--text-muted)]"
        style={{ height }}
      >
        No latency samples in this range
      </div>
    );
  }

  const values = points.map((p) => p.latencyMs);
  const min = Math.max(0, Math.min(...values) - 8);
  const max = Math.max(min + 20, Math.max(...values) + 8);

  const coords = points.map((pt, i) => {
    const x = points.length === 1 ? width / 2 : (i / (points.length - 1)) * width;
    const norm = (pt.latencyMs - min) / (max - min);
    const y = height - 8 - norm * (height - 18);
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full overflow-visible"
      style={{ height }}
      aria-label="Latency sparkline"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
