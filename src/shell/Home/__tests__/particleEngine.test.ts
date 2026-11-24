import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  DENSITY_CAPS,
  INTRO_ASSEMBLE_MS,
  INTRO_VORTEX_MS,
  createParticles,
  resolveParticleCap,
  sampleAlphaPoints,
  stepDownGovernorLevel,
  stepParticles,
} from '../particleEngine';

test('sampleAlphaPoints enforces density caps across low/medium/high', () => {
  const width = 200;
  const height = 200;
  const solidAlpha = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    solidAlpha[i * 4 + 3] = 255;
  }

  for (const density of ['low', 'medium', 'high'] as const) {
    const cap = DENSITY_CAPS[density];
    const sampled = sampleAlphaPoints(solidAlpha, width, height, cap);
    assert.ok(
      sampled.points.length <= cap,
      `Sampled count (${sampled.points.length}) exceeded cap ${cap} for ${density}`,
    );
  }
});

test('performance governor steps down monotonically high -> medium -> low -> static', () => {
  assert.equal(stepDownGovernorLevel('high'), 'medium');
  assert.equal(stepDownGovernorLevel('medium'), 'low');
  assert.equal(stepDownGovernorLevel('low'), 'static');
  assert.equal(stepDownGovernorLevel('static'), 'static');
  assert.equal(resolveParticleCap('high', 'low'), DENSITY_CAPS.low);
});

test('stepParticles runs vortex -> burst -> assemble -> scatter physics deterministically', () => {
  const particles = createParticles(
    [
      [400, 300],
      [420, 300],
    ],
    1000,
    800,
    4,
    () => 0.5,
  );

  stepParticles(particles, {
    t: 500,
    dtMs: 16.667,
    width: 1000,
    height: 800,
    mouseMode: 'scatter',
    mx: -999,
    my: -999,
    ambient: false,
    idleMotion: true,
    rng: () => 0.5,
  });
  assert.equal(particles[0]!.b, false, 'Still in vortex before 1500 ms');

  stepParticles(particles, {
    t: INTRO_VORTEX_MS + 100,
    dtMs: 16.667,
    width: 1000,
    height: 800,
    mouseMode: 'scatter',
    mx: -999,
    my: -999,
    ambient: false,
    idleMotion: true,
    rng: () => 0.5,
  });
  assert.equal(particles[0]!.b, true, 'Burst triggers after 1500 ms');

  for (let i = 0; i < 60; i++) {
    stepParticles(particles, {
      t: INTRO_ASSEMBLE_MS + 900 + i * 16.667,
      dtMs: 16.667,
      width: 1000,
      height: 800,
      mouseMode: 'off',
      mx: 400,
      my: 300,
      ambient: false,
      idleMotion: false,
      rng: () => 0.5,
    });
  }
  assert.ok(
    Math.hypot(particles[0]!.hx - particles[0]!.x, particles[0]!.hy - particles[0]!.y) < 12,
  );

  // Scatter pushes nearby particles away when mouseMode === 'scatter'
  const beforeVx = particles[0]!.vx;
  stepParticles(particles, {
    t: INTRO_ASSEMBLE_MS + 2500,
    dtMs: 16.667,
    width: 1000,
    height: 800,
    mouseMode: 'scatter',
    mx: particles[0]!.x - 10,
    my: particles[0]!.y,
    ambient: false,
    idleMotion: false,
  });
  assert.ok(particles[0]!.vx > beforeVx, 'Scatter accelerates particle away from pointer');
});
