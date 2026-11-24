import React from 'react';
import { pushToast } from '@/ui/primitives';
import themesData from '@/ui/themes.json';
import {
  createParticles,
  sampleAlphaPoints,
  stepDownGovernorLevel,
  wordmarkCenterY,
  type Particle,
} from './particleEngine';
import type { GovernorLevel } from './homeTelemetryStore';

export interface HomePalette {
  bg: string;
  buckets: [string, string, string, string];
}

export const DEFAULT_HOME_PALETTE: HomePalette = {
  bg: themesData.themes.graphite.tokens.bg,
  buckets: [
    themesData.homeColors.graphite.p[0]!,
    themesData.homeColors.graphite.p[1]!,
    themesData.homeColors.graphite.p[2]!,
    themesData.homeColors.graphite.p[3]!,
  ],
};

export function readHomePaletteFromDom(): HomePalette {
  const s = getComputedStyle(document.documentElement);
  const val = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: val('--bg', DEFAULT_HOME_PALETTE.bg),
    buckets: [
      val('--home-p1', DEFAULT_HOME_PALETTE.buckets[0]),
      val('--home-p2', DEFAULT_HOME_PALETTE.buckets[1]),
      val('--home-p3', DEFAULT_HOME_PALETTE.buckets[2]),
      val('--home-p4', DEFAULT_HOME_PALETTE.buckets[3]),
    ],
  };
}

export function buildParticlesForViewport(width: number, height: number, cap: number): Particle[] {
  const w = Math.min(2560, Math.max(280, Math.round(width)));
  const h = Math.min(1600, Math.max(300, Math.round(height)));
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return [];

  const face = '"Inter", system-ui, -apple-system, sans-serif';
  octx.font = `700 100px ${face}`;
  const measured = Math.max(1, octx.measureText('SOREN').width);
  const fontSize = Math.max(28, Math.floor((100 * (w * 0.84)) / measured));
  octx.font = `700 ${fontSize}px ${face}`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.fillStyle = 'white';
  octx.fillText('SOREN', w / 2, wordmarkCenterY(h));

  const img = octx.getImageData(0, 0, w, h).data;
  const { points, step } = sampleAlphaPoints(img, w, h, cap);
  const sx = width / w;
  const sy = height / h;
  const scaled =
    sx === 1 && sy === 1 ? points : points.map(([px, py]): [number, number] => [px * sx, py * sy]);
  return createParticles(scaled, width, height, step);
}

export function drawParticleCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: HomePalette,
  particles: Particle[],
): void {
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  for (let b = 0; b < 4; b++) {
    ctx.fillStyle = palette.buckets[b] ?? palette.buckets[0];
    ctx.beginPath();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]!;
      if (p.c === b) {
        ctx.rect(p.x, p.y, p.s, p.s);
      }
    }
    ctx.fill();
  }
}

export function resetParticlesToVortex(particles: Particle[], width: number, height: number): void {
  const cx = width / 2;
  const cyy = wordmarkCenterY(height);
  for (const p of particles) {
    p.b = false;
    p.assembled = false;
    p.ang = Math.random() * Math.PI * 2;
    p.vx = 0;
    p.vy = 0;
    p.x = cx;
    p.y = cyy;
  }
}

export function settleParticlesHome(particles: Particle[]): void {
  for (const p of particles) {
    p.x = p.hx;
    p.y = p.hy;
    p.vx = 0;
    p.vy = 0;
    p.b = true;
    p.assembled = true;
  }
}

export function pulseParticlesOutward(particles: Particle[], width: number, height: number): void {
  const cx = width / 2;
  const cyy = wordmarkCenterY(height);
  for (const p of particles) {
    const dx = p.x - cx;
    const dy = p.y - cyy;
    const dist = Math.hypot(dx, dy) || 1;
    const v = 3 + Math.random() * 3;
    p.vx += (dx / dist) * v;
    p.vy += (dy / dist) * v;
  }
}

export function waitForHomeFontsReady(onReady: () => void): () => void {
  let active = true;
  const readyPromise =
    typeof document !== 'undefined' && document.fonts?.ready
      ? document.fonts.ready.catch((err) => {
          console.warn('[HomeLayer] font readiness failed; using fallback font:', err);
        })
      : Promise.resolve();
  const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
  void Promise.race([readyPromise, timeout]).then(() => {
    if (active) onReady();
  });
  return () => {
    active = false;
  };
}

export function attachHomePointerListeners(
  cv: HTMLCanvasElement,
  pointerRef: React.MutableRefObject<{ mx: number; my: number }>,
  setCount: (count: number) => void,
): () => void {
  const onMove = (e: PointerEvent) => {
    pointerRef.current.mx = e.clientX;
    pointerRef.current.my = e.clientY;
  };
  const onLeave = () => {
    pointerRef.current.mx = -999;
    pointerRef.current.my = -999;
  };
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerdown', onMove);
  cv.addEventListener('pointerleave', onLeave);
  setCount(3);
  return () => {
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerdown', onMove);
    cv.removeEventListener('pointerleave', onLeave);
    setCount(0);
  };
}

export function evaluateGovernorWindow(opts: {
  now: number;
  rawDt: number;
  workMs: number;
  ambient: boolean;
  throttled: boolean;
  sample: {
    sumMs: number;
    slowFrames: number;
    frames: number;
    windowStart: number;
    slowWindows: number;
  };
  currentGovernor: GovernorLevel;
  toastedRef: React.MutableRefObject<boolean>;
  setMetrics: (patch: {
    fps?: number;
    governorLevel?: GovernorLevel;
    autoReduced?: boolean;
  }) => void;
}): void {
  const {
    now,
    rawDt,
    workMs,
    ambient,
    throttled,
    sample,
    currentGovernor,
    toastedRef,
    setMetrics,
  } = opts;
  // Ignore isolated tab-resume/screenshot pauses >80ms so one compositor stall does not poison the 2s window.
  if (!throttled && rawDt > 80) return;
  const clampedDt = Math.min(rawDt, 120);
  const effectiveMs = throttled ? Math.max(clampedDt, 34) : clampedDt;
  sample.sumMs += effectiveMs;
  if (throttled || (!ambient && workMs > 18)) {
    sample.slowFrames += 1;
  }
  sample.frames += 1;
  if (now - sample.windowStart < 2000) return;

  const avgMs = sample.sumMs / Math.max(1, sample.frames);
  setMetrics({ fps: Math.round(1000 / Math.max(1, avgMs)) });

  const lagRatio = sample.slowFrames / Math.max(1, sample.frames);
  const windowLagged = throttled || (!ambient && lagRatio >= 0.5);
  sample.slowWindows = windowLagged ? sample.slowWindows + 1 : 0;

  const shouldStepDown = throttled ? avgMs > 24 : sample.slowWindows >= 2;
  if (shouldStepDown && currentGovernor !== 'static') {
    sample.slowWindows = 0;
    setMetrics({ governorLevel: stepDownGovernorLevel(currentGovernor), autoReduced: true });
    if (!toastedRef.current) {
      toastedRef.current = true;
      pushToast({
        title: 'Home animation reduced to keep things smooth',
        tone: 'warn',
        source: 'home',
      });
    }
  }
  sample.sumMs = 0;
  sample.slowFrames = 0;
  sample.frames = 0;
  sample.windowStart = now;
}
