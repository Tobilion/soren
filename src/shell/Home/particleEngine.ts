import type { HomeDensity, HomeMouseMode } from '@/contract';
import type { GovernorLevel } from './homeTelemetryStore';

export const DENSITY_CAPS: Record<HomeDensity, number> = {
  low: 1200,
  medium: 2500,
  high: 4000,
};

export const INTRO_VORTEX_MS = 1500;
export const INTRO_ASSEMBLE_MS = 2200;
export const ASK_REVEAL_DELAY_MS = 1500; // Total 3700 ms <= 4500 ms

export interface Particle {
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  rad: number;
  sp: number;
  dl: number;
  c: 0 | 1 | 2 | 3;
  s: number;
  ph: number;
  b: boolean;
  assembled: boolean;
}

export function wordmarkCenterY(height: number): number {
  return height * 0.36;
}

export function sampleAlphaPoints(
  rgbaData: Uint8ClampedArray,
  width: number,
  height: number,
  cap: number,
): { points: Array<[number, number]>; step: number } {
  const sampleGrid = (stride: number): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let y = 0; y < height; y += stride) {
      for (let x = 0; x < width; x += stride) {
        const idx = (y * width + x) * 4 + 3;
        if ((rgbaData[idx] ?? 0) > 128) {
          out.push([x, y]);
        }
      }
    }
    return out;
  };

  let step = width < 400 ? 3 : 4;
  let points = sampleGrid(step);
  while (points.length > cap && step < 32) {
    step += 1;
    points = sampleGrid(step);
  }
  return { points: points.slice(0, cap), step };
}

export function createParticles(
  points: Array<[number, number]>,
  width: number,
  height: number,
  step: number,
  rng: () => number = Math.random,
): Particle[] {
  const cx = width / 2;
  const cyy = wordmarkCenterY(height);
  const scale = Math.min(1.4, Math.max(1, step / 3.4));
  const minDim = Math.min(width, height);

  return points.map(([hx, hy]) => ({
    hx,
    hy,
    x: cx,
    y: cyy,
    vx: 0,
    vy: 0,
    ang: rng() * Math.PI * 2,
    rad: 8 + rng() * minDim * 0.3,
    sp: 0.7 + rng() * 0.6,
    dl: (hx / Math.max(1, width)) * 600 + rng() * 250,
    c: Math.min(3, Math.floor(rng() * 4)) as 0 | 1 | 2 | 3,
    s: Number(((1.5 + rng() * 0.9) * scale).toFixed(2)),
    ph: rng() * Math.PI * 2,
    b: false,
    assembled: false,
  }));
}

export function stepParticles(
  parts: Particle[],
  opts: {
    t: number;
    dtMs: number;
    width: number;
    height: number;
    mouseMode: HomeMouseMode;
    mx: number;
    my: number;
    ambient: boolean;
    idleMotion: boolean;
    rng?: () => number;
  },
): { anyJustAssembled: boolean; allAssembled: boolean } {
  const { t, dtMs, width, height, mouseMode, mx, my, ambient, idleMotion } = opts;
  const rng = opts.rng ?? Math.random;
  const f = Math.min(dtMs, 50) / 16.667;
  const cx = width / 2;
  const cyy = wordmarkCenterY(height);

  let anyJustAssembled = false;
  let assembledCount = 0;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    if (t < INTRO_VORTEX_MS) {
      const rr = p.rad * (0.55 + 0.45 * Math.sin(t * 0.003 + p.ph));
      p.ang += (3.2 / (p.rad + 24)) * p.sp * f;
      p.x = cx + Math.cos(p.ang) * rr;
      p.y = cyy + Math.sin(p.ang) * rr * 0.38;
      continue;
    }

    if (!p.b) {
      p.b = true;
      const a = Math.atan2(p.y - cyy, p.x - cx) + (rng() - 0.5) * 1.4;
      const v = 3 + rng() * 7;
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
    }

    let dm: number;
    if (t > INTRO_ASSEMBLE_MS + p.dl) {
      const k = 0.055;
      const driftX = idleMotion ? Math.sin(t * 0.0012 + p.ph) * 0.7 : 0;
      const driftY = idleMotion ? Math.cos(t * 0.0011 + p.ph) * 0.7 : 0;
      p.vx += (p.hx + driftX - p.x) * k * f;
      p.vy += (p.hy + driftY - p.y) * k * f;
      dm = Math.pow(0.84, f);
    } else {
      dm = Math.pow(0.965, f);
    }

    p.vx *= dm;
    p.vy *= dm;

    if (!ambient && mouseMode !== 'off' && mx > -900) {
      const dx = p.x - mx;
      const dy = p.y - my;
      const d2 = dx * dx + dy * dy;
      const radius = mouseMode === 'scatter' ? 70 : 120;
      if (d2 < radius * radius) {
        const dist = Math.sqrt(d2) || 1;
        const s = 1 - dist / radius;
        if (mouseMode === 'scatter') {
          p.vx += (dx / dist) * s * s * 5 * f;
          p.vy += (dy / dist) * s * s * 5 * f;
        } else {
          p.vx -= (dx / dist) * s * 0.7 * f;
          p.vy -= (dy / dist) * s * 0.7 * f;
        }
      }
    }

    p.x += p.vx * f;
    p.y += p.vy * f;

    if (t > INTRO_ASSEMBLE_MS + p.dl) {
      const distHome = Math.hypot(p.hx - p.x, p.hy - p.y);
      if (distHome < 2.5) {
        if (!p.assembled) {
          p.assembled = true;
          anyJustAssembled = true;
        }
      }
    }
    if (p.assembled) assembledCount += 1;
  }

  return {
    anyJustAssembled,
    allAssembled: parts.length > 0 && assembledCount === parts.length,
  };
}

export function stepDownGovernorLevel(level: GovernorLevel): GovernorLevel {
  if (level === 'high') return 'medium';
  if (level === 'medium') return 'low';
  return 'static';
}

export function resolveParticleCap(
  settingDensity: HomeDensity,
  governorLevel: GovernorLevel,
): number {
  if (governorLevel === 'static') return DENSITY_CAPS.low;
  const order: Record<HomeDensity, number> = { low: 0, medium: 1, high: 2 };
  const effective = order[governorLevel] < order[settingDensity] ? governorLevel : settingDensity;
  return DENSITY_CAPS[effective];
}
