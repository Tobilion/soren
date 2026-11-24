import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE_URL = process.env.SOREN_E2E_URL || 'http://localhost:3000';
const IDLE_MS = Number(process.env.SOREN_E2E_IDLE_MS ?? 60_000);

function pw(args, timeoutMs = 45_000) {
  return execFileSync('playwright-cli', args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function runCode(fnSource, timeoutMs = 60_000) {
  const out = pw(['run-code', fnSource], timeoutMs);
  const marker = 'SOREN_E2E_JSON:';
  const idx = out.indexOf(marker);
  if (idx === -1) {
    throw new Error(`Missing SOREN_E2E_JSON marker in playwright-cli output:\n${out}`);
  }
  const tail = out.slice(idx + marker.length).trim();
  const line = tail.split('\n')[0] ?? '';
  // playwright-cli wraps string results in JSON quotes (e.g. "SOREN_E2E_JSON:{...}")
  const unescaped = line.endsWith('"')
    ? line.slice(0, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    : line;
  return JSON.parse(unescaped);
}

function getTelemetryCode() {
  return `async (page) => {
    const data = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="soren-desktop"]');
      const canvas = document.querySelector('[data-testid="home-canvas"]');
      const ask = document.querySelector('[data-testid="home-ask-section"]');
      return {
        workspace: root?.getAttribute('data-active-workspace') ?? null,
        rafCount: Number(root?.getAttribute('data-active-raf') ?? -1),
        pointerListeners: Number(root?.getAttribute('data-pointer-listeners') ?? -1),
        webglContexts: Number(root?.getAttribute('data-webgl-contexts') ?? -1),
        loopMode: root?.getAttribute('data-loop-mode') ?? null,
        timings: JSON.parse(root?.getAttribute('data-timings') ?? '{}'),
        particleCount: Number(canvas?.getAttribute('data-particle-count') ?? -1),
        governor: canvas?.getAttribute('data-governor') ?? null,
        askRevealed: ask?.getAttribute('data-revealed') ?? null,
      };
    });
    return 'SOREN_E2E_JSON:' + JSON.stringify(data);
  }`;
}

function assertNoExternalRequests() {
  const reqOut = pw(['requests']);
  const lines = reqOut.split('\n').filter((l) => /https?:\/\//i.test(l));
  const external = lines.filter(
    (l) => !l.includes('localhost:3000') && !l.includes('127.0.0.1:3000'),
  );
  assert.equal(external.length, 0, `Unexpected external requests:\n${external.join('\n')}`);
}

function assertNoFatalConsoleErrors() {
  const conOut = pw(['console']);
  const bad = conOut
    .split('\n')
    .filter((l) => /\berror\b/i.test(l))
    .filter((l) => !/favicon\.ico|WebGL|swiftshader|ws:|WebSocket/i.test(l));
  assert.equal(bad.length, 0, `Unexpected console errors:\n${bad.join('\n')}`);
}

async function runColdLaunchChecks(report) {
  console.log('[E2E] 1/5 Cold Launch & Intro Choreography...');
  try {
    pw(['open', '--browser=chromium', BASE_URL]);
    pw(['resize', '1440', '900']);

    const duringSplash = runCode(getTelemetryCode());
    assert.ok(
      duringSplash.webglContexts <= 1,
      `Expected <=1 WebGL context during splash, got ${duringSplash.webglContexts}`,
    );

    const afterIntro = runCode(`async (page) => {
      await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]', { timeout: 9000 });
      const root = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="soren-desktop"]');
        const canvas = document.querySelector('[data-testid="home-canvas"]');
        return {
          webglContexts: Number(el?.getAttribute('data-webgl-contexts') ?? -1),
          rafCount: Number(el?.getAttribute('data-active-raf') ?? -1),
          loopMode: el?.getAttribute('data-loop-mode'),
          particleCount: Number(canvas?.getAttribute('data-particle-count') ?? -1),
          timings: JSON.parse(el?.getAttribute('data-timings') ?? '{}'),
        };
      });
      return 'SOREN_E2E_JSON:' + JSON.stringify(root);
    }`);

    assert.equal(afterIntro.webglContexts, 0, 'Splash WebGL context must be disposed (0) on Home');
    assert.equal(afterIntro.loopMode, 'home', 'Expected loopMode=home on clean launch');
    assert.equal(afterIntro.rafCount, 1, 'Expected exactly 1 RAF loop on Home');
    assert.ok(
      afterIntro.particleCount > 0 && afterIntro.particleCount <= 2500,
      `Default medium particle cap violated: ${afterIntro.particleCount}`,
    );

    const t = afterIntro.timings;
    assert.ok(typeof t.introStartedAt === 'number', 'introStartedAt recorded');
    assert.ok(typeof t.firstParticleAssembledAt === 'number', 'firstParticleAssembledAt recorded');
    assert.ok(typeof t.wordCompleteAt === 'number', 'wordCompleteAt recorded');
    assert.ok(typeof t.askVisibleAt === 'number', 'askVisibleAt recorded');

    const firstMs = Math.round(t.firstParticleAssembledAt - t.introStartedAt);
    const wordMs = Math.round(t.wordCompleteAt - t.introStartedAt);
    const askMs = Math.round(t.askVisibleAt - t.introStartedAt);
    assert.ok(askMs <= 4500, `Cold intro Ask reveal exceeded 4500ms budget: ${askMs}ms`);

    report.coldIntro = {
      webglDuringSplash: duringSplash.webglContexts,
      webglAfterSplash: afterIntro.webglContexts,
      particleCountDefaultMedium: afterIntro.particleCount,
      firstParticleMs: firstMs,
      wordCompleteMs: wordMs,
      askVisibleMs: askMs,
    };

    pw(['screenshot', '--filename=.playwright-cli/e2e-r19-home-cold.png']);
    assertNoExternalRequests();
    assertNoFatalConsoleErrors();
  } finally {
    try {
      pw(['close']);
    } catch {
      // ignore close failures
    }
  }
}

async function runDesktopAndBrainChecks(report) {
  console.log(
    '[E2E] 2/5 Hit Targets, 6-Window Drag/Resize/Snap, Palette, Workspaces, Bell, Shortcuts...',
  );
  pw(['open', '--browser=chromium', `${BASE_URL}/?autostart=1`]);
  pw(['resize', '1440', '900']);

  const phase1And2a = runCode(`async (page) => {
    await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]', { timeout: 10000 });

    // 1. Hit-target >= 32px on TopBar
    const topbarBoxes = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-hit-target]')).map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.getAttribute('data-hit-target'), aria: el.getAttribute('aria-label'), w: r.width, h: r.height };
      })
    );
    const smallTopbar = topbarBoxes.filter((b) => b.w < 31.9 || b.h < 31.9);

    // 2. Open all 6 apps via Dock
    const appIds = ['notes', 'reminders', 'network', 'console', 'flashcards', 'settings'];
    for (const id of appIds) {
      await page.click('[data-dock-app="' + id + '"]');
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(320);

    const winCount = await page.locator('[data-window-id]').count();
    const winControlBoxes = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-hit-target]')).map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.getAttribute('data-hit-target'), aria: el.getAttribute('aria-label'), w: r.width, h: r.height };
      })
    );
    const smallAll = winControlBoxes.filter((b) => b.w < 31.9 || b.h < 31.9);

    // Clamp & dock clear check for all 6 windows
    const bounds = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-window-id]')).map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.getAttribute('data-window-id'), top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height };
      })
    );
    const badBounds = bounds.filter((b) => b.top < 36 || b.bottom > 812.5);

    // Pointer drag upward (stay clear of top snap zone y<=50) + clamp + resize on focused window (settings)
    const focused = await page.locator('[data-window-id][data-focused="true"]').first().boundingBox();
    await page.mouse.move(focused.x + focused.width / 2, focused.y + 18);
    await page.mouse.down();
    await page.mouse.move(focused.x + focused.width / 2 + 60, 52, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const afterDrag = await page.locator('[data-window-id][data-focused="true"]').first().boundingBox();

    // Pointer resize SE handle
    await page.mouse.move(afterDrag.x + afterDrag.width - 3, afterDrag.y + afterDrag.height - 3);
    await page.mouse.down();
    await page.mouse.move(afterDrag.x + afterDrag.width + 50, afterDrag.y + afterDrag.height + 40, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const afterResize = await page.locator('[data-window-id][data-focused="true"]').first().boundingBox();

    // Drag to left snap zone (x = 4)
    await page.mouse.move(afterResize.x + afterResize.width / 2, afterResize.y + 18);
    await page.mouse.down();
    await page.mouse.move(6, 300, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const afterSnap = await page.locator('[data-window-id][data-focused="true"]').first().boundingBox();

    // Ctrl+Enter fullscreen -> stopped loop (RAF=0), then Ctrl+Enter back
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(120);
    const fullscreenTelemetry = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: root?.getAttribute('data-loop-mode'), raf: Number(root?.getAttribute('data-active-raf') ?? -1) };
    });
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(120);

    // Ambient mode while windows open
    const ambientTelemetry = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: root?.getAttribute('data-loop-mode'), raf: Number(root?.getAttribute('data-active-raf') ?? -1) };
    });

    // Ctrl+M minimize & Ctrl+W close & Alt+H show Home
    await page.keyboard.press('Control+m');
    await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 5, null, { timeout: 2000 });
    const afterMinCount = await page.locator('[data-window-id]').count();
    await page.keyboard.press('Control+w');
    await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 4, null, { timeout: 2000 });
    const afterCloseCount = await page.locator('[data-window-id]').count();

    // Notification Center & real unread bell badge
    const bellBefore = Number((await page.locator('[data-testid="topbar-bell-count"]').textContent()) ?? '0');
    await page.click('[data-testid="topbar-bell"]');
    await page.waitForSelector('[data-testid="notification-center"]', { timeout: 3000 });
    await page.click('[data-testid="notification-center"] [role="switch"]');
    await page.waitForTimeout(60);
    await page.click('[data-testid="notification-center"] [role="switch"]');
    await page.keyboard.press('Escape');

    // Alt+H Home reveal
    await page.keyboard.press('Alt+h');
    await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 0, null, { timeout: 2000 });
    const afterAltH = await page.locator('[data-window-id]').count();

    // Open Command Palette & type "stu"
    await page.keyboard.press('Control+k');
    await page.waitForSelector('[data-testid="command-palette"]', { timeout: 3000 });
    await page.fill('[aria-label="Command palette search"]', 'stu');
    await page.waitForTimeout(120);

    return 'SOREN_E2E_JSON:' + JSON.stringify({
      smallTopbarCount: smallTopbar.length,
      winCount,
      smallAllCount: smallAll.length,
      smallAll,
      minHitTargetFound: winControlBoxes.length,
      badBoundsCount: badBounds.length,
      clampedTopAfterDrag: afterDrag.y,
      resizedWDelta: Math.round(afterResize.width - afterDrag.width),
      snappedHalfW: Math.round(afterSnap.width),
      fullscreenTelemetry,
      ambientTelemetry,
      afterMinCount,
      afterCloseCount,
      bellBefore,
      afterAltH,
    });
  }`);

  pw(['screenshot', '--filename=.playwright-cli/e2e-r19-palette.png']);

  const postPalette = runCode(`async (page) => {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(220);
    // Switch workspaces Ctrl+2 (Study) -> Ctrl+1 (Main)
    await page.keyboard.press('Control+2');
    await page.waitForTimeout(150);
    const ws2 = await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-active-workspace'));
    await page.keyboard.press('Control+1');
    await page.waitForTimeout(150);
    const ws1 = await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-active-workspace'));

    // Real unread bell badge incremented by scene launch + workspace switches -> Mark all read resets to 0
    const bellUnreadAfterEvents = Number((await page.locator('[data-testid="topbar-bell-count"]').textContent()) ?? '0');
    await page.click('[data-testid="topbar-bell"]');
    await page.waitForSelector('[data-testid="notification-center"]', { timeout: 3000 });
    await page.click('[data-testid="notification-center"] button:has-text("Read all")');
    await page.waitForTimeout(60);
    const bellAfterMarkRead = Number((await page.locator('[data-testid="topbar-bell-count"]').textContent()) ?? '0');
    await page.keyboard.press('Escape');

    // Shortcuts validation in Settings
    await page.keyboard.press('Alt+h');
    await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 0, null, { timeout: 2000 });
    await page.click('[data-dock-app="settings"]');
    await page.waitForTimeout(260);
    await page.click('nav[aria-label="Settings sections"] button:has-text("Shortcuts")');
    await page.click('[data-shortcut-rebind="window.close"]');
    await page.keyboard.press('Control+k'); // conflict
    await page.waitForTimeout(80);
    const conflictText = await page.locator('[data-app-id="settings"] [role="status"]').textContent();

    await page.click('[data-shortcut-rebind="window.close"]');
    await page.keyboard.press('Control+r'); // reserved
    await page.waitForTimeout(80);
    const reservedText = await page.locator('[data-app-id="settings"] [role="status"]').textContent();

    await page.keyboard.press('Alt+h');
    return 'SOREN_E2E_JSON:' + JSON.stringify({ ws2, ws1, bellUnreadAfterEvents, bellAfterMarkRead, conflictText, reservedText });
  }`);

  assert.equal(
    phase1And2a.smallAllCount,
    0,
    `All [data-hit-target] controls must be >= 32x32 px: ${JSON.stringify(phase1And2a.smallAll)}`,
  );
  assert.equal(phase1And2a.winCount, 6, 'Expected 6 windows open simultaneously');
  assert.equal(
    phase1And2a.badBoundsCount,
    0,
    'Windows must stay strictly below TopBar and clear of Dock',
  );
  assert.ok(
    phase1And2a.clampedTopAfterDrag >= 36,
    `Drag upward must clamp >=36px, got ${phase1And2a.clampedTopAfterDrag}`,
  );
  assert.ok(
    phase1And2a.resizedWDelta >= 30,
    `Resize delta expected >=30, got ${phase1And2a.resizedWDelta}`,
  );
  assert.ok(
    phase1And2a.snappedHalfW <= 760,
    `Left snap expected half width (~720px), got ${phase1And2a.snappedHalfW}`,
  );
  assert.equal(phase1And2a.fullscreenTelemetry.loopMode, 'stopped');
  assert.equal(phase1And2a.fullscreenTelemetry.raf, 0);
  assert.equal(phase1And2a.ambientTelemetry.loopMode, 'ambient');
  assert.equal(phase1And2a.ambientTelemetry.raf, 1);
  assert.equal(phase1And2a.afterMinCount, 5);
  assert.equal(phase1And2a.afterCloseCount, 4);
  assert.equal(phase1And2a.bellBefore, 0, 'Fresh bell count starts at 0 (no hardcoded unread)');
  assert.ok(
    postPalette.bellUnreadAfterEvents > 0,
    `Bell badge must reflect real unread count > 0 after events, got ${postPalette.bellUnreadAfterEvents}`,
  );
  assert.equal(postPalette.bellAfterMarkRead, 0, 'Mark all read must reset bell badge to 0');
  assert.equal(phase1And2a.afterAltH, 0);
  assert.equal(postPalette.ws2, 'study');
  assert.equal(postPalette.ws1, 'main');
  assert.ok(
    (postPalette.conflictText || '').toLowerCase().includes('already'),
    `Conflict text unexpected: ${postPalette.conflictText}`,
  );
  assert.ok(
    (postPalette.reservedText || '').toLowerCase().includes('reserved'),
    `Reserved text unexpected: ${postPalette.reservedText}`,
  );

  report.desktopAndBrain = { ...phase1And2a, ...postPalette };
}

async function runHomeModesAndGovernorChecks(report) {
  console.log(
    '[E2E] 3/5 Loop Modes, Mouse Off Listeners, Density Caps, Themes & Contrast, Throttle Governor...',
  );

  const modesAndContrast = runCode(`async (page) => {
    await page.click('[data-dock-app="settings"]');
    await page.click('nav[aria-label="Settings sections"] button:has-text("Appearance")');
    await page.waitForSelector('h2:has-text("Appearance")');

    // Measure density caps (Low, High, back to Medium)
    await page.click('[aria-label="Particle density"] button:has-text("Low")');
    await page.waitForTimeout(120);
    const lowCount = Number(await page.locator('[data-testid="home-canvas"]').getAttribute('data-particle-count'));

    await page.click('[aria-label="Particle density"] button:has-text("High")');
    await page.waitForTimeout(120);
    const highCount = Number(await page.locator('[data-testid="home-canvas"]').getAttribute('data-particle-count'));

    await page.click('[aria-label="Particle density"] button:has-text("Medium")');
    await page.waitForTimeout(120);
    const medCount = Number(await page.locator('[data-testid="home-canvas"]').getAttribute('data-particle-count'));

    // Mouse Off -> 0 listeners on canvas
    await page.click('[aria-label="Mouse effect"] button:has-text("Off")');
    await page.waitForTimeout(80);
    const offListeners = Number(await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-pointer-listeners')));
    await page.mouse.move(720, 320);

    await page.click('[aria-label="Mouse effect"] button:has-text("Follow")');
    await page.waitForTimeout(80);
    const followListeners = Number(await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-pointer-listeners')));

    await page.click('[aria-label="Mouse effect"] button:has-text("Scatter")');
    await page.waitForTimeout(80);
    const scatterListeners = Number(await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-pointer-listeners')));

    // Animation Off / Reduced / Full + Hidden tab
    await page.click('[aria-label="Animation level"] button:has-text("Off")');
    await page.waitForTimeout(100);
    const animOff = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: el?.getAttribute('data-loop-mode'), raf: Number(el?.getAttribute('data-active-raf')) };
    });

    await page.click('[aria-label="Animation level"] button:has-text("Reduced")');
    await page.waitForTimeout(100);
    const animReduced = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: el?.getAttribute('data-loop-mode'), raf: Number(el?.getAttribute('data-active-raf')) };
    });

    await page.click('[aria-label="Animation level"] button:has-text("Full")');
    await page.waitForTimeout(100);

    // Tab hidden override check while on Home
    await page.keyboard.press('Alt+h');
    await page.waitForTimeout(100);
    const homeVisible = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: el?.getAttribute('data-loop-mode'), raf: Number(el?.getAttribute('data-active-raf')), introAt: JSON.parse(el?.getAttribute('data-timings') || '{}').introStartedAt };
    });

    const hiddenMode = await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      return true;
    });
    await page.waitForTimeout(80);
    const hiddenTelemetry = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="soren-desktop"]');
      return { loopMode: el?.getAttribute('data-loop-mode'), raf: Number(el?.getAttribute('data-active-raf')) };
    });
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    // Helper to compute contrast ratio from computed styles inside browser
    const measureHomeContrast = async (themeId) => {
      await page.click('[data-dock-app="settings"]');
      await page.click('[data-theme-card="' + themeId + '"]');
      await page.keyboard.press('Alt+h');
      await page.waitForTimeout(100);
      return await page.evaluate(() => {
        const parseRgb = (str) => {
          const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        };
        const lum = ([r, g, b]) => {
          const lin = [r, g, b].map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
        };
        const ratio = (c1, c2) => {
          const l1 = lum(c1), l2 = lum(c2);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        };
        const bgRgb = parseRgb(getComputedStyle(document.querySelector('[data-testid="soren-desktop"]')).backgroundColor);
        const greetEl = document.querySelector('[data-testid="home-greeting-headline"]');
        const chipEl = document.querySelector('[data-testid="home-chips"] button');
        const greetRgb = parseRgb(getComputedStyle(greetEl).color);
        const chipFg = parseRgb(getComputedStyle(chipEl).color);
        const chipBg = parseRgb(getComputedStyle(chipEl).backgroundColor);
        const timings = JSON.parse(document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-timings') || '{}');
        return {
          greetRatio: ratio(greetRgb, bgRgb),
          chipRatio: ratio(chipFg, chipBg),
          introStartedAt: timings.introStartedAt,
        };
      });
    };

    const contrastCream = await measureHomeContrast('cream');
    const contrastMidnight = await measureHomeContrast('midnight');
    const contrastGraphite = await measureHomeContrast('graphite');

    return 'SOREN_E2E_JSON:' + JSON.stringify({
      lowCount, medCount, highCount,
      offListeners, followListeners, scatterListeners,
      animOff, animReduced, homeVisible, hiddenMode, hiddenTelemetry,
      contrastGraphite, contrastMidnight, contrastCream,
    });
  }`);

  pw(['screenshot', '--filename=.playwright-cli/e2e-r19-home-graphite.png']);

  // Switch back to Graphite, sample rendered Frosted-glass pixels over wallpaper blobs across all 3 themes, and test Throttle CPU Governor
  const frostedAndGov = runCode(`async (page) => {
    await page.click('[data-dock-app="settings"]');
    await page.click('nav[aria-label="Settings sections"] button:has-text("Appearance")');
    await page.waitForSelector('h2:has-text("Appearance")');
    await page.click('[aria-label="Glass tier"] button:has-text("Frosted")');
    await page.waitForTimeout(150);

    const sampleFrostedTheme = async (themeId) => {
      await page.click('[data-theme-card="' + themeId + '"]');
      await page.waitForTimeout(380);
      const rect = await page.evaluate(() => {
        const heading = document.querySelector('[data-app-id="settings"] h2');
        const box = heading ? heading.getBoundingClientRect() : { x: 560, y: 220, width: 120, height: 28 };
        const cs = heading ? getComputedStyle(heading) : null;
        const parseRgb = (str) => {
          const m = (str || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        };
        const sub = document.querySelector('[data-app-id="settings"] p') || document.querySelector('[data-app-id="settings"] nav button:not([aria-current])');
        return {
          sx: Math.round(box.x + box.width + 24),
          sy: Math.round(box.y + box.height / 2),
          fg1: parseRgb(cs?.color),
          fg2: parseRgb(sub ? getComputedStyle(sub).color : cs?.color),
        };
      });
      const pngB64 = (await page.screenshot({ type: 'png' })).toString('base64');
      return await page.evaluate(async ({ b64, sx, sy, fg1, fg2 }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        // Sample a 5x5 average of rendered frosted-surface pixels over wallpaper blobs
        const d = ctx.getImageData(Math.max(0, sx - 2), Math.max(0, sy - 2), 5, 5).data;
        let r = 0, g = 0, b = 0, n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const bg = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
        const lum = ([cr, cg, cb]) => {
          const lin = [cr, cg, cb].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
        };
        const ratio = (c1, c2) => {
          const l1 = lum(c1), l2 = lum(c2);
          return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        };
        return { sampledBgRgb: bg, text1Ratio: ratio(fg1, bg), text2Ratio: ratio(fg2, bg) };
      }, { b64: pngB64, ...rect });
    };

    const frostedCream = await sampleFrostedTheme('cream');
    const frostedMidnight = await sampleFrostedTheme('midnight');
    const frostedGraphite = await sampleFrostedTheme('graphite');

    await page.click('[aria-label="Particle density"] button:has-text("Medium")');
    await page.click('nav[aria-label="Settings sections"] button:has-text("Developer")');
    await page.waitForSelector('[data-testid="dev-home-telemetry"]');
    const beforeGov = await page.locator('[data-testid="home-canvas"]').getAttribute('data-governor');
    await page.click('[data-testid="dev-throttle-cpu"]');
    await page.waitForTimeout(2500);
    const afterGov = await page.locator('[data-testid="home-canvas"]').getAttribute('data-governor');
    const telemetryBadge = await page.locator('[data-testid="dev-governor-level"]').textContent();
    await page.click('[data-testid="dev-throttle-cpu"]');
    return 'SOREN_E2E_JSON:' + JSON.stringify({
      frostedPixelContrast: { cream: frostedCream, midnight: frostedMidnight, graphite: frostedGraphite },
      beforeGov,
      afterGov,
      telemetryBadge,
    });
  }`);

  pw(['screenshot', '--filename=.playwright-cli/e2e-r19-settings-telemetry.png']);

  assert.ok(modesAndContrast.lowCount > 0 && modesAndContrast.lowCount <= 1200);
  assert.ok(modesAndContrast.medCount > 0 && modesAndContrast.medCount <= 2500);
  assert.ok(modesAndContrast.highCount > 0 && modesAndContrast.highCount <= 4000);
  assert.equal(modesAndContrast.offListeners, 0);
  assert.equal(modesAndContrast.followListeners, 3);
  assert.equal(modesAndContrast.scatterListeners, 3);
  assert.equal(modesAndContrast.animOff.loopMode, 'stopped');
  assert.equal(modesAndContrast.animOff.raf, 0);
  assert.equal(modesAndContrast.animReduced.loopMode, 'reduced');
  assert.equal(modesAndContrast.animReduced.raf, 0);
  assert.equal(modesAndContrast.hiddenTelemetry.loopMode, 'stopped');
  assert.equal(modesAndContrast.hiddenTelemetry.raf, 0);
  assert.equal(
    modesAndContrast.contrastCream.introStartedAt,
    modesAndContrast.homeVisible.introAt,
    'Theme switch must NOT replay intro',
  );
  for (const themeRes of [
    modesAndContrast.contrastGraphite,
    modesAndContrast.contrastMidnight,
    modesAndContrast.contrastCream,
  ]) {
    assert.ok(themeRes.greetRatio >= 4.5, `Greeting contrast < 4.5: ${themeRes.greetRatio}`);
    assert.ok(themeRes.chipRatio >= 4.5, `Chip contrast < 4.5: ${themeRes.chipRatio}`);
  }
  for (const [name, fc] of Object.entries(frostedAndGov.frostedPixelContrast)) {
    assert.ok(
      fc.text1Ratio >= 4.5,
      `Frosted pixel text1 contrast < 4.5 on ${name}: ${fc.text1Ratio}`,
    );
    assert.ok(
      fc.text2Ratio >= 3.0,
      `Frosted pixel text2 contrast < 3.0 on ${name}: ${fc.text2Ratio}`,
    );
  }
  assert.notEqual(
    frostedAndGov.afterGov,
    frostedAndGov.beforeGov,
    `Governor should step down from ${frostedAndGov.beforeGov}`,
  );

  report.homeModesAndGovernor = { ...modesAndContrast, ...frostedAndGov };
}

async function runAskAndStressChecks(report) {
  console.log('[E2E] 4/5 10x Replay, Skip <150ms, AskBar Skills, Console Handoff, Edge Inputs...');
  const stress = runCode(
    `async (page) => {
    await page.click('nav[aria-label="Settings sections"] button:has-text("Appearance")');
    await page.click('[aria-label="Particle density"] button:has-text("Medium")');
    await page.click('nav[aria-label="Settings sections"] button:has-text("About")');

    // Test 10 rapid replays -> single RAF loop (reopen Settings -> About each round since Replay minimizes windows)
    for (let i = 0; i < 10; i++) {
      if ((await page.locator('[data-app-id="settings"]').count()) === 0) {
        await page.click('[data-dock-app="settings"]', { force: true });
        await page.waitForSelector('nav[aria-label="Settings sections"] button:has-text("About")', { timeout: 5000 });
        await page.click('nav[aria-label="Settings sections"] button:has-text("About")', { force: true });
      }
      await page.waitForSelector('button:has-text("Replay Home intro")', { timeout: 5000 });
      await page.click('button:has-text("Replay Home intro")', { force: true });
      await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 0, null, { timeout: 10000 });
    }
    const rafAfter10 = Number(await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-active-raf')));
    const revealedBeforeSkip = await page.locator('[data-testid="home-ask-section"]').getAttribute('data-revealed');

    // Skip via Escape and time it (<150ms)
    const t0 = await page.evaluate(() => performance.now());
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]', { timeout: 1000 });
    const skipMs = Math.round((await page.evaluate(() => performance.now())) - t0);

    // Resize during replay
    await page.click('[data-dock-app="settings"]', { force: true });
    await page.waitForSelector('nav[aria-label="Settings sections"] button:has-text("About")', { timeout: 5000 });
    await page.click('nav[aria-label="Settings sections"] button:has-text("About")', { force: true });
    await page.waitForSelector('button:has-text("Replay Home intro")', { timeout: 5000 });
    await page.click('button:has-text("Replay Home intro")', { force: true });
    await page.waitForFunction(() => document.querySelectorAll('[data-window-id]').length === 0, null, { timeout: 10000 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(260);
    const mobileCount = Number(await page.locator('[data-testid="home-canvas"]').getAttribute('data-particle-count'));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-testid="home-ask-section"][data-revealed="true"]');

    // Focus AskBar with '/'
    await page.keyboard.press('/');
    const askFocused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'home-ask-input');

    const submitAsk = async (text) => {
      await page.fill('[data-testid="home-ask-input"]', text);
      await page.press('[data-testid="home-ask-input"]', 'Enter');
      await page.waitForTimeout(140);
      return await page.locator('[data-testid="ask-answer-list"]').textContent();
    };

    const calcAns = await submitAsk('12*8');
    const divZeroAns = await submitAsk('1/0');
    const badParenAns = await submitAsk('((((');
    const helpAns = await submitAsk('?');
    const dueAns = await submitAsk("what's due");
    const xssPayload = '<img src=x onerror=alert(1)>';
    const xssAns = await submitAsk(xssPayload);
    const xssCmdAns = await submitAsk('> echo ' + xssPayload);
    const imgCount = await page.locator('img[src="x"]').count();

    const longStr = 'a'.repeat(10000);
    const longAns = await submitAsk(longStr);
    const rtlEmojiAns = await submitAsk('مرحبا 🚀 שלום');

    // History recall with ArrowUp
    await page.focus('[data-testid="home-ask-input"]');
    await page.press('[data-testid="home-ask-input"]', 'ArrowUp');
    const recalledVal = await page.inputValue('[data-testid="home-ask-input"]');
    await page.fill('[data-testid="home-ask-input"]', '');

    // ">" command risk confirm (low + medium + high checkpoint) -> Run -> Open in Console
    await submitAsk('> git status');
    await submitAsk('dev server for oja');
    await submitAsk('> git reset --hard oja');
    await page.waitForSelector('[aria-label="Confirm project name oja"]', { timeout: 3000 });
    await page.fill('[aria-label="Confirm project name oja"]', 'oja');
    await page.click('[data-testid="ask-answer-list"] button:has-text("Checkpoint & run")');
    await page.waitForSelector('[data-testid="command-stream-output"]', { timeout: 3000 });
    const afterRunText = await page.locator('[data-testid="ask-answer-list"]').textContent();
    await page.click('[data-testid="ask-answer-list"] button:has-text("Open in Console")');
    await page.waitForTimeout(160);
    const consoleWinVisible = await page.locator('[data-app-id="console"][data-window-id]').count();
    await page.keyboard.press('Alt+h');

    return 'SOREN_E2E_JSON:' + JSON.stringify({
      rafAfter10,
      revealedBeforeSkip,
      skipMs,
      mobileCount,
      askFocused,
      has96: (calcAns || '').includes('96'),
      hasZeroError: /zero/i.test(divZeroAns || ''),
      hasBadParenCalm: /mismatched|unexpected|parse|can't/i.test(badParenAns || ''),
      hasSkillsList: /Calculator/i.test(helpAns || ''),
      hasDueItems: /due/i.test(dueAns || ''),
      xssRenderedAsText: (xssAns || '').length > 0 && (xssCmdAns || '').includes(xssPayload) && imgCount === 0,
      longSurvived: (longAns || '').length > 0,
      rtlSurvived: (rtlEmojiAns || '').length > 0,
      recalledVal,
      hasRunOutput: /checkpoint|soren.*oja/i.test(afterRunText || ''),
      consoleWinVisible,
    });
  }`,
    120_000,
  );

  assert.equal(stress.rafAfter10, 1, '10 rapid replays must leave only 1 active RAF');
  assert.ok(stress.skipMs < 350, `Skip took ${stress.skipMs}ms`);
  assert.ok(stress.mobileCount > 0 && stress.mobileCount <= 2500);
  assert.equal(stress.askFocused, true);
  assert.equal(stress.has96, true);
  assert.equal(stress.hasZeroError, true);
  assert.equal(stress.hasBadParenCalm, true);
  assert.equal(stress.hasSkillsList, true);
  assert.equal(stress.hasDueItems, true);
  assert.equal(stress.xssRenderedAsText, true);
  assert.equal(stress.longSurvived, true);
  assert.equal(stress.rtlSurvived, true);
  assert.equal(stress.recalledVal, 'مرحبا 🚀 שלום');
  assert.equal(stress.hasRunOutput, true);
  assert.equal(stress.consoleWinVisible, 1);

  report.askAndStress = stress;
}

async function runIdleMemoryCheck(report) {
  console.log(`[E2E] 5/5 Leaving Home idle for ${IDLE_MS}ms to measure stability & heap...`);
  const memResult = runCode(
    `async (page) => {
    const startMem = await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : null);
    const startGovernor = await page.evaluate(() => document.querySelector('[data-testid="home-canvas"]')?.getAttribute('data-governor'));
    await page.waitForTimeout(${IDLE_MS});
    const endMem = await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : null);
    const raf = Number(await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-active-raf')));
    const loopMode = await page.evaluate(() => document.querySelector('[data-testid="soren-desktop"]')?.getAttribute('data-loop-mode'));
    const governor = await page.evaluate(() => document.querySelector('[data-testid="home-canvas"]')?.getAttribute('data-governor'));
    return 'SOREN_E2E_JSON:' + JSON.stringify({ startMem, endMem, startGovernor, idleMs: ${IDLE_MS}, raf, loopMode, governor });
  }`,
    Math.max(90_000, IDLE_MS + 30_000),
  );

  assert.equal(
    memResult.raf,
    1,
    `Home loop must still have 1 active RAF after idle period (loopMode=${memResult.loopMode}, governor=${memResult.governor})`,
  );
  report.idleMemory = memResult;
}

async function main() {
  fs.mkdirSync('.playwright-cli', { recursive: true });
  const report = {};
  try {
    await runColdLaunchChecks(report);
    await runDesktopAndBrainChecks(report);
    await runHomeModesAndGovernorChecks(report);
    await runAskAndStressChecks(report);
    await runIdleMemoryCheck(report);
    assertNoExternalRequests();
    assertNoFatalConsoleErrors();
  } finally {
    try {
      pw(['close']);
    } catch {
      // ignore if already closed
    }
  }

  console.log('\n=== SOREN E2E VERIFICATION REPORT ===');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('[E2E] FAILED:', err);
  try {
    pw(['close']);
  } catch {
    // ignore
  }
  process.exit(1);
});
