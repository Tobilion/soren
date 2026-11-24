import assert from 'node:assert/strict';
import { test } from 'vitest';
import { LayoutConfigSchema, type WindowState } from '@/contract';
import { CANVAS_INSETS } from '../canvasInsets';
import {
  clampWindowToCanvas,
  computeCascadeOrigin,
  computeSnapRect,
  DEFAULT_CANVAS,
  normalizeZOrder,
} from '../layoutMath';

function makeWin(overrides: Partial<WindowState> = {}): WindowState {
  return {
    id: 'w1',
    appId: 'notes',
    x: 100,
    y: 100,
    w: 500,
    h: 400,
    z: 1,
    mode: 'normal',
    minimized: false,
    workspaceId: 'main',
    ...overrides,
  };
}

test('clampWindowToCanvas keeps full title bar AND bottom edge clear of TopBar and Dock', () => {
  const farLeft = clampWindowToCanvas(makeWin({ x: -900, y: 120 }), DEFAULT_CANVAS);
  assert.ok(farLeft.x + farLeft.w >= 120, 'Window dragged far left stays reachable');

  const farRight = clampWindowToCanvas(makeWin({ x: 3000, y: 120 }), DEFAULT_CANVAS);
  assert.ok(farRight.x <= DEFAULT_CANVAS.width - 120, 'Window dragged far right stays reachable');

  const aboveTop = clampWindowToCanvas(makeWin({ x: 100, y: -200 }), DEFAULT_CANVAS);
  assert.ok(aboveTop.y >= DEFAULT_CANVAS.topInset, 'Window cannot slide above top bar');

  const belowBottom = clampWindowToCanvas(makeWin({ x: 100, y: 2000, h: 400 }), DEFAULT_CANVAS);
  const freeBottom = DEFAULT_CANVAS.height - DEFAULT_CANVAS.bottomInset;
  assert.ok(belowBottom.y >= DEFAULT_CANVAS.topInset, 'Clamped top stays below top bar');
  assert.ok(
    belowBottom.y + belowBottom.h <= freeBottom,
    `Bottom edge (${belowBottom.y + belowBottom.h}) must stay clear of dock (${freeBottom})`,
  );
  assert.ok(belowBottom.y + 36 <= freeBottom, 'Full title bar stays clear of dock');
});

test('clampWindowToCanvas shrinks oversized heights to keep both top and bottom clear of dock', () => {
  const tall = clampWindowToCanvas(makeWin({ y: 40, h: 1200 }), DEFAULT_CANVAS);
  const freeHeight = DEFAULT_CANVAS.height - DEFAULT_CANVAS.topInset - DEFAULT_CANVAS.bottomInset;
  assert.equal(tall.h, freeHeight);
  assert.equal(tall.y, DEFAULT_CANVAS.topInset);
  assert.equal(tall.y + tall.h, DEFAULT_CANVAS.height - DEFAULT_CANVAS.bottomInset);
});

test('computeSnapRect halves and thirds fit within canvas cleanly', () => {
  const left = computeSnapRect('snapped-left', DEFAULT_CANVAS);
  const right = computeSnapRect('snapped-right', DEFAULT_CANVAS);
  assert.equal(left.w, right.w);
  assert.ok(left.x + left.w < right.x);

  const t1 = computeSnapRect('snapped-left-third', DEFAULT_CANVAS);
  const t2 = computeSnapRect('snapped-center-third', DEFAULT_CANVAS);
  const t3 = computeSnapRect('snapped-right-third', DEFAULT_CANVAS);
  assert.ok(t1.x + t1.w < t2.x && t2.x + t2.w < t3.x);
});

test('normalizeZOrder places focused window at highest z index across 6 windows', () => {
  const wins = [1, 2, 3, 4, 5, 6].map((n) => makeWin({ id: `w${n}`, z: n }));
  const updated = normalizeZOrder(wins, 'w2');
  const w2 = updated.find((w) => w.id === 'w2')!;
  assert.equal(w2.z, 6);
  const zs = updated.map((w) => w.z).sort((a, b) => a - b);
  assert.deepEqual(zs, [1, 2, 3, 4, 5, 6]);
});

test('computeCascadeOrigin centers first new window in free area above dock and keeps cascaded windows clear', () => {
  const size = { w: 600, h: 400 };
  const freeHeight = DEFAULT_CANVAS.height - DEFAULT_CANVAS.topInset - DEFAULT_CANVAS.bottomInset;
  const expectedCenterX = Math.round((DEFAULT_CANVAS.width - size.w) / 2);
  const expectedCenterY = Math.round(DEFAULT_CANVAS.topInset + (freeHeight - size.h) / 2);

  const first = computeCascadeOrigin([], size, DEFAULT_CANVAS);
  assert.equal(first.x, expectedCenterX);
  assert.equal(first.y, expectedCenterY);

  const existing: WindowState[] = [];
  for (let i = 0; i < 6; i++) {
    const pos = computeCascadeOrigin(existing, size, DEFAULT_CANVAS);
    assert.ok(pos.y >= DEFAULT_CANVAS.topInset);
    assert.ok(pos.y + size.h <= DEFAULT_CANVAS.height - DEFAULT_CANVAS.bottomInset);
    existing.push(makeWin({ id: `w${i}`, x: pos.x, y: pos.y, w: size.w, h: size.h }));
  }
});

test('LayoutConfigSchema rejects corrupt saved layout payloads', () => {
  const bad = LayoutConfigSchema.safeParse({ version: 1, windows: 'corrupt' });
  assert.equal(bad.success, false);
});

test('1280x800 layout save and restore preserves identical window rectangles via CANVAS_INSETS', () => {
  const canvas1280 = { width: 1280, height: 800, ...CANVAS_INSETS };
  const winA = clampWindowToCanvas(
    makeWin({ id: 'a', appId: 'notes', x: 100, y: CANVAS_INSETS.topInset + 20, w: 540, h: 420 }),
    canvas1280,
  );
  const winB = clampWindowToCanvas(
    makeWin({ id: 'b', appId: 'settings', x: 640, y: CANVAS_INSETS.topInset + 40, w: 600, h: 480 }),
    canvas1280,
  );

  const savedJson = JSON.stringify({
    version: 1,
    activeWorkspaceId: 'main',
    windows: [winA, winB],
    focusedWindowId: winB.id,
  });

  const restored = LayoutConfigSchema.parse(JSON.parse(savedJson));
  const clampedAfterRestore = restored.windows.map((w) => clampWindowToCanvas(w, canvas1280));
  assert.deepEqual(
    clampedAfterRestore.map((w) => ({ id: w.id, x: w.x, y: w.y, w: w.w, h: w.h })),
    [
      { id: winA.id, x: winA.x, y: winA.y, w: winA.w, h: winA.h },
      { id: winB.id, x: winB.x, y: winB.y, w: winB.w, h: winB.h },
    ],
  );
});
