import React from 'react';
import type { AnimationLevel } from '@/contract';

export interface DialGaugeProps {
  value: number | null;
  max?: number;
  displayValue: string;
  unit: string;
  label: string;
  statusText: string;
  statusTone?: 'ok' | 'warn' | 'danger' | 'neutral';
  animationLevel?: AnimationLevel;
  size?: number;
}

const START_ANGLE = -125;
const END_ANGLE = 125;
const TICK_COUNT = 44;

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

export function DialGauge({
  value,
  max = 120,
  displayValue,
  unit,
  label,
  statusText,
  statusTone = 'ok',
  animationLevel = 'full',
  size = 228,
}: DialGaugeProps): React.ReactElement {
  const ratio = value === null || max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const needleDeg = START_ANGLE + ratio * (END_ANGLE - START_ANGLE);
  const instantJump = animationLevel === 'reduced' || animationLevel === 'off';

  const statusColorClass =
    statusTone === 'danger'
      ? 'text-[var(--danger)]'
      : statusTone === 'warn'
        ? 'text-[var(--warn)]'
        : statusTone === 'ok'
          ? 'text-[var(--ok)]'
          : 'text-[var(--text-muted)]';

  const cx = 120;
  const cy = 114;
  const outerR = 96;

  return (
    <div className="flex flex-col items-center select-none" data-testid="network-dial-gauge">
      <div className="relative flex items-center justify-center" style={{ width: size, height: Math.round(size * 0.84) }}>
        <svg viewBox="0 0 240 202" className="w-full h-full overflow-visible" aria-hidden="true">
          {Array.from({ length: TICK_COUNT + 1 }, (_, idx) => {
            const frac = idx / TICK_COUNT;
            const angle = START_ANGLE + frac * (END_ANGLE - START_ANGLE);
            const isMajor = idx % 4 === 0;
            const p1 = polarToCartesian(cx, cy, outerR - (isMajor ? 11 : 6), angle);
            const p2 = polarToCartesian(cx, cy, outerR, angle);
            const lit = frac <= ratio && value !== null;
            return (
              <line
                key={idx}
                x1={p1.x.toFixed(2)}
                y1={p1.y.toFixed(2)}
                x2={p2.x.toFixed(2)}
                y2={p2.y.toFixed(2)}
                stroke={lit ? 'var(--accent)' : 'var(--border-strong)'}
                strokeWidth={isMajor ? 2 : 1.2}
                strokeLinecap="round"
                opacity={lit ? 0.95 : isMajor ? 0.72 : 0.42}
              />
            );
          })}

          {/* Needle rotates exclusively via CSS transform */}
          <g
            data-testid="dial-gauge-needle"
            style={{
              transform: `rotate(${needleDeg}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: instantJump
                ? 'none'
                : 'transform var(--dur-slow) var(--ease-out)',
            }}
          >
            <polygon
              points={`${cx - 2.4},${cy - 8} ${cx},${cy - 82} ${cx + 2.4},${cy - 8}`}
              fill="var(--text-muted)"
              opacity="0.72"
            />
            <circle cx={cx} cy={cy} r="4.5" fill="var(--border-strong)" />
          </g>
        </svg>

        <div className="absolute inset-x-0 bottom-5 flex flex-col items-center text-center pointer-events-none">
          <div className="flex items-baseline gap-1.5">
            <span
              data-testid="dial-gauge-value"
              className="font-serif-display text-4xl font-semibold tabular-nums tracking-tight text-[var(--heading)]"
            >
              {displayValue}
            </span>
            <span
              data-testid="dial-gauge-unit"
              className="font-serif-display text-base text-[var(--text-muted)]"
            >
              {unit}
            </span>
          </div>
          <span className="text-xs font-medium text-[var(--text)] mt-0.5">{label}</span>
          <span className={`text-xs mt-1 ${statusColorClass}`}>Status: {statusText}</span>
        </div>
      </div>
    </div>
  );
}
