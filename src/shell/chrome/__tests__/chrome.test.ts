import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'vitest';
import type { WindowState } from '@/contract';
import { eventBus } from '@/core/eventBus';
import {
  clearAppRegistry,
  clearToolRegistry,
  getAllTools,
  registerApp,
  registerTool,
} from '@/core/registry';
import { dispatchFiredReminder } from '@/core/scheduler/dispatchReminder';
import { getServices } from '@/services';
import { MockPlatformService } from '@/services/platform/platform.mock';
import { migrateLegacyReminderSnapshot } from '@/services/reminders/reminders.mock';
import type { ReminderItem } from '@/services/reminders/reminders.types';
import {
  clampWindowToCanvas,
  computeSnapRect,
  detectSnapZone,
  scaleLaunchSize,
} from '@/shell/layout/layoutMath';
import { computeRestoredFullscreenWindows } from '@/shell/layout/workspacePersistence';
import { createSeedWorkspaces } from '@/shell/layout/workspaceSeeds';
import {
  connectNotificationToastBridge,
  useNotificationStore,
} from '@/shell/Notifications/notificationStore';
import { resolveEffectiveRadiusPx } from '@/shell/theme/ThemeEngine';
import { CHROME_STYLES, resolveWindowChromeStyle } from '../chromeStyles';
import { useWindowSettingsStore } from '../windowSettingsStore';

const DummyComp = () => null;

function makeReminder(id: string, title: string, action: ReminderItem['action']): ReminderItem {
  return {
    id,
    title,
    dueAt: 1000,
    priority: 'medium',
    repeat: 'none',
    action,
    completedAt: null,
    snoozedUntil: null,
    firedAt: null,
    lastOccurrenceAt: null,
    missed: false,
    notifyBrowser: false,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

beforeEach(async () => {
  clearToolRegistry();
  clearAppRegistry();
  await getServices().storage.remove('windows.v1');
});

describe('Phase 3.5 PlatformService & Auto WindowChrome resolution', () => {
  test('maps Win32, MacIntel, Linux x86_64, unknown, and unavailable safely', () => {
    const winPlatform = new MockPlatformService(() => ({ platform: 'Win32' }));
    const macPlatform = new MockPlatformService(() => ({ platform: 'MacIntel' }));
    const linuxPlatform = new MockPlatformService(() => ({ platform: 'Linux x86_64' }));
    const unknownPlatform = new MockPlatformService(() => ({ platform: 'TempleOS' }));

    assert.equal(winPlatform.getOS(), 'win32');
    assert.equal(macPlatform.getOS(), 'darwin');
    assert.equal(linuxPlatform.getOS(), 'linux');
    assert.equal(unknownPlatform.getOS(), 'unknown');

    assert.equal(
      resolveWindowChromeStyle(
        'auto',
        () => winPlatform.getOS(),
        () => true,
      ),
      'windows',
    );
    assert.equal(
      resolveWindowChromeStyle(
        'auto',
        () => macPlatform.getOS(),
        () => true,
      ),
      'mac',
    );
    assert.equal(
      resolveWindowChromeStyle(
        'auto',
        () => linuxPlatform.getOS(),
        () => true,
      ),
      'minimal',
    );
    assert.equal(
      resolveWindowChromeStyle(
        'auto',
        () => unknownPlatform.getOS(),
        () => true,
      ),
      'minimal',
    );
    assert.equal(
      resolveWindowChromeStyle('auto', undefined, () => false),
      'mac',
    );
    assert.equal(
      resolveWindowChromeStyle(
        'auto',
        () => {
          throw new Error('sensor unavailable');
        },
        () => true,
      ),
      'mac',
    );
  });

  test('corner radius precedence: user override > style default > theme fallback', () => {
    assert.equal(
      resolveEffectiveRadiusPx(
        { radiusPx: 14, radiusOverridePx: null },
        CHROME_STYLES.mac.defaultRadiusPx,
      ),
      16,
    );
    assert.equal(
      resolveEffectiveRadiusPx(
        { radiusPx: 14, radiusOverridePx: null },
        CHROME_STYLES.windows.defaultRadiusPx,
      ),
      8,
    );
    assert.equal(
      resolveEffectiveRadiusPx(
        { radiusPx: 14, radiusOverridePx: null },
        CHROME_STYLES.minimal.defaultRadiusPx,
      ),
      12,
    );
    assert.equal(
      resolveEffectiveRadiusPx(
        { radiusPx: 14, radiusOverridePx: 22 },
        CHROME_STYLES.windows.defaultRadiusPx,
      ),
      22,
    );
    assert.equal(resolveEffectiveRadiusPx({ radiusPx: 14, radiusOverridePx: null }, undefined), 14);
  });

  test('corrupt windows.v1 storage values fall back to default safely and emit reset toast', async () => {
    const { useToastStore } = await import('@/ui/primitives');
    for (const bad of [
      'banana',
      null,
      42,
      { version: 1, style: null },
      { version: 1, style: 'amiga' },
    ]) {
      useToastStore.getState().clearAll();
      await getServices().storage.set('windows.v1', bad as never);
      await useWindowSettingsStore.getState().hydrate();
      const st = useWindowSettingsStore.getState();
      assert.equal(st.settings.style, 'mac');
      assert.equal(st.resolvedStyle, 'mac');
      assert.equal(st.settings.snapTolerancePx, 24);
      const toasts = useToastStore.getState().toasts;
      assert.ok(
        toasts.some((t) => t.title === 'Invalid window settings reset'),
        `Expected reset toast for corrupt value: ${JSON.stringify(bad)}`,
      );
    }
  });
});

describe('Phase 3.5 Geometry table with chrome heights 32 and 36', () => {
  test('clamp, snap, fullscreen restore, min height, snap tolerance, and launch scale', () => {
    const canvas = { width: 1280, height: 720, topInset: 36, bottomInset: 88 };
    const cases: Array<{
      caseName: string;
      chromeH: number;
      rect: { x: number; y: number; w: number; h: number };
    }> = [];

    for (const styleId of ['mac', 'windows', 'minimal'] as const) {
      const chromeH = CHROME_STYLES[styleId].titleBarHeightPx;
      const minH = chromeH + 120;
      const clampedTiny = clampWindowToCanvas(
        {
          id: 'w1',
          appId: 'notes',
          x: 50,
          y: 10,
          w: 200,
          h: 80,
          z: 1,
          mode: 'normal',
          minimized: false,
          workspaceId: 'main',
        },
        canvas,
        { w: 280, h: minH },
      );
      assert.ok(clampedTiny.h >= minH, `${styleId} minH violated: ${clampedTiny.h} < ${minH}`);
      assert.ok(clampedTiny.y >= canvas.topInset);
      cases.push({
        caseName: `${styleId}-min-clamp`,
        chromeH,
        rect: { x: clampedTiny.x, y: clampedTiny.y, w: clampedTiny.w, h: clampedTiny.h },
      });

      const snapped = computeSnapRect('fullscreen', canvas);
      const restoreTarget: WindowState = {
        id: 'w2',
        appId: 'notes',
        ...snapped,
        z: 2,
        mode: 'fullscreen',
        minimized: false,
        workspaceId: 'main',
        restoreRect: { x: 140, y: 90, w: 620, h: 420 },
      };
      const [restored] = computeRestoredFullscreenWindows([restoreTarget], restoreTarget, canvas);
      assert.deepEqual(
        { x: restored.x, y: restored.y, w: restored.w, h: restored.h },
        restoreTarget.restoreRect,
      );
      cases.push({
        caseName: `${styleId}-fs-restore`,
        chromeH,
        rect: { x: restored.x, y: restored.y, w: restored.w, h: restored.h },
      });
    }

    assert.equal(detectSnapZone(8, 200, canvas, 8), 'snapped-left');
    assert.equal(detectSnapZone(10, 200, canvas, 8), null);
    assert.equal(detectSnapZone(60, 200, canvas, 64), 'snapped-left');
    assert.deepEqual(scaleLaunchSize({ w: 600, h: 400 }, 'compact'), { w: 510, h: 340 });
    assert.deepEqual(scaleLaunchSize({ w: 600, h: 400 }, 'comfortable'), { w: 600, h: 400 });
    assert.deepEqual(scaleLaunchSize({ w: 600, h: 400 }, 'large'), { w: 720, h: 480 });
    assert.equal(createSeedWorkspaces(canvas).length, 3);

    console.log('\n[CHROME_GEOMETRY_TABLE]');
    console.table(cases);
  });
});

describe('F1 Dynamic Tool Registry & Legacy Migration', () => {
  test('runtime fake tool registration executes via dispatchFiredReminder & unavailable target warns', async () => {
    registerApp({
      id: 'toolbox',
      manifest: {
        name: 'Toolbox',
        icon: 'toolbox',
        version: '0.1.0',
        accentHue: 25,
        defaultSize: { w: 720, h: 520 },
        minSize: { w: 360, h: 280 },
        permissions: [],
        identity: { headerStyle: 'plain', surface: 'default' },
      },
      Window: DummyComp,
      lifecycle: {
        onActivate: () => {},
        onSuspend: () => {},
        onResume: () => {},
        onDispose: () => {},
      },
    });

    registerTool({
      id: 'fake-probe',
      manifest: {
        name: 'Fake Probe Tool',
        icon: 'toolbox',
        keywords: ['probe', 'test'],
      },
      Tool: DummyComp,
    });

    assert.ok(getAllTools().some((t) => t.id === 'fake-probe'));

    connectNotificationToastBridge();
    useNotificationStore.getState().clearAll();

    const openedTools: Array<{ toolId: string; popOut?: boolean }> = [];
    const offTool = eventBus.on('tool.open', (p) => openedTools.push(p));

    dispatchFiredReminder(
      makeReminder('rem-fake-tool', 'Run Fake Probe', { type: 'openTool', toolId: 'fake-probe' }),
    );
    dispatchFiredReminder(
      makeReminder('rem-missing-tool', 'Open ghost tool', {
        type: 'openTool',
        toolId: 'nonexistent-tool',
      }),
    );
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(openedTools.length, 1);
    assert.equal(openedTools[0]?.toolId, 'fake-probe');
    const items = useNotificationStore.getState().items;
    assert.ok(
      items.some((n) => n.title.toLowerCase().includes('unavailable') && n.tone === 'warn'),
      'Expected unavailable warning notification in Notification Center for missing tool target',
    );

    offTool();
  });

  test('migrates legacy tool IDs cleanly and preserves unknown IDs gracefully', () => {
    const res = migrateLegacyReminderSnapshot({
      version: 1,
      reminders: [
        makeReminder('r1', 'Format payload', { type: 'openTool', toolId: 'json-formatter' }),
        makeReminder('r2', 'Contrast check', { type: 'openTool', toolId: 'color-contrast' }),
        makeReminder('r3', 'Sprint timer', { type: 'openTool', toolId: 'timer' }),
        makeReminder('r4', 'Custom', { type: 'openTool', toolId: 'custom-unknown' }),
      ],
    });

    assert.equal(res.migrated, true);
    assert.equal((res.snapshot.reminders[0].action as { toolId: string }).toolId, 'json-tool');
    assert.equal((res.snapshot.reminders[1].action as { toolId: string }).toolId, 'color-picker');
    assert.equal((res.snapshot.reminders[2].action as { toolId: string }).toolId, 'timer');
    assert.equal((res.snapshot.reminders[3].action as { toolId: string }).toolId, 'custom-unknown');
  });
});
