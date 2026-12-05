import React from 'react';
import { commandRegistry, setLastConsoleHandoff } from '@/core/commands';
import { eventBus } from '@/core/eventBus';
import { useSceneStore } from '@/core/scenes/sceneStore';
import { matchShortcutEvent } from '@/core/shortcuts';
import { CommandPalette } from '@/shell/CommandPalette/CommandPalette';
import { AskBar } from '@/shell/Home/AskBar';
import { HomeLayer } from '@/shell/Home/HomeLayer';
import { useHomeTelemetryStore } from '@/shell/Home/homeTelemetryStore';
import { CANVAS_INSETS } from '@/shell/layout/canvasInsets';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { NotificationCenter } from '@/shell/Notifications/NotificationCenter';
import {
  connectNotificationToastBridge,
  useNotificationStore,
} from '@/shell/Notifications/notificationStore';
import { useShortcutStore } from '@/shell/shortcuts/shortcutStore';
import { LogoReveal } from '@/shell/Splash/LogoReveal';
import { useTitleBarOverlay } from '@/shell/chrome/useTitleBarOverlay';
import { useWindowSettingsStore } from '@/shell/chrome/windowSettingsStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { FocusScreenOverlay, startDailyAppSchedulers } from '@/modules/registerAll';
import { pushToast, ToastViewport, TooltipProvider } from '@/ui/primitives';
import { Dock } from './Dock';
import { useDockStore } from './dockStore';
import { TopBar } from './TopBar';
import { WindowManager } from './WindowManager';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function Desktop(): React.ReactElement {
  useTitleBarOverlay();
  const hydrateWindowSettings = useWindowSettingsStore((s) => s.hydrate);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const setThemeId = useThemeStore((s) => s.setThemeId);
  const hydrateLayout = useLayoutStore((s) => s.hydrate);
  const hydrateShortcuts = useShortcutStore((s) => s.hydrate);
  const hydrateScenes = useSceneStore((s) => s.hydrate);
  const hydrateNotifications = useNotificationStore((s) => s.hydrate);
  const toggleNotifications = useNotificationStore((s) => s.togglePanel);
  const hydrateDock = useDockStore((s) => s.hydrate);

  const openApp = useLayoutStore((s) => s.openApp);
  const closeWindow = useLayoutStore((s) => s.closeWindow);
  const minimizeWindow = useLayoutStore((s) => s.minimizeWindow);
  const minimizeAll = useLayoutStore((s) => s.minimizeAllActiveWorkspaceWindows);
  const toggleFullscreen = useLayoutStore((s) => s.toggleFullscreen);
  const switchWorkspaceByIndex = useLayoutStore((s) => s.switchWorkspaceByIndex);
  const resetLayout = useLayoutStore((s) => s.resetLayout);
  const windows = useLayoutStore((s) => s.windows);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);

  const animation = useThemeStore((s) => s.settings.animation);
  const glass = useThemeStore((s) => s.settings.glass);
  const themeLoaded = useThemeStore((s) => s.loaded);

  const activeRafCount = useHomeTelemetryStore((s) => s.activeRafCount);
  const canvasPointerListeners = useHomeTelemetryStore((s) => s.canvasPointerListeners);
  const webglContextsAlive = useHomeTelemetryStore((s) => s.webglContextsAlive);
  const homeLoopMode = useHomeTelemetryStore((s) => s.loopMode);
  const homeTimings = useHomeTelemetryStore((s) => s.timings);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [splashOpen, setSplashOpen] = React.useState(!autostart);
  const [askRevealed, setAskRevealed] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [paletteInitialQuery, setPaletteInitialQuery] = React.useState('');

  React.useEffect(() => {
    connectNotificationToastBridge();
    void hydrateWindowSettings().then(() => hydrateTheme());
    void hydrateShortcuts();
    void hydrateScenes();
    void hydrateNotifications();
    void hydrateDock();
    void hydrateLayout({
      width: window.innerWidth,
      height: window.innerHeight,
      ...CANVAS_INSETS,
    });
    return startDailyAppSchedulers();
  }, [
    hydrateWindowSettings,
    hydrateTheme,
    hydrateShortcuts,
    hydrateScenes,
    hydrateNotifications,
    hydrateDock,
    hydrateLayout,
  ]);

  React.useEffect(() => {
    commandRegistry.registerShellCommands([
      {
        id: 'shell.home',
        title: 'Show Home Desktop',
        subtitle: 'Minimize workspace windows',
        keywords: ['home', 'desktop', 'particles', 'ask'],
        run: () => eventBus.emit('home.show', { source: 'command' }),
      },
      {
        id: 'shell.replay-home',
        title: 'Replay Home Intro',
        subtitle: 'Vortex -> burst -> SOREN animation',
        keywords: ['replay', 'intro', 'vortex', 'home'],
        run: () => {
          eventBus.emit('home.show', { source: 'command' });
          eventBus.emit('home.replayIntro', { source: 'settings' });
        },
      },
      {
        id: 'shell.notifications',
        title: 'Toggle Notification Center',
        subtitle: 'Open unread alerts and DND',
        keywords: ['bell', 'notifications', 'dnd'],
        run: () => toggleNotifications(),
      },
      {
        id: 'shell.theme.cream',
        title: 'Switch Theme: Cream',
        subtitle: 'Warm paper light theme',
        keywords: ['theme', 'cream', 'light'],
        run: () => setThemeId('cream'),
      },
      {
        id: 'shell.theme.graphite',
        title: 'Switch Theme: Graphite',
        subtitle: 'Matte charcoal dark theme',
        keywords: ['theme', 'graphite', 'dark'],
        run: () => setThemeId('graphite'),
      },
      {
        id: 'shell.theme.midnight',
        title: 'Switch Theme: Midnight',
        subtitle: 'Deep navy dark theme',
        keywords: ['theme', 'midnight', 'navy'],
        run: () => setThemeId('midnight'),
      },
      {
        id: 'shell.layout.reset',
        title: 'Reset Window Layout',
        subtitle: 'Restore default desktop windows',
        keywords: ['reset', 'layout', 'windows'],
        run: () => resetLayout(),
      },
    ]);
  }, [setThemeId, toggleNotifications, resetLayout]);

  React.useEffect(() => {
    const offOpen = eventBus.on('window.open', ({ appId }) => openApp(appId));
    const offToolOpen = eventBus.on('tool.open', ({ toolId, popOut }) => {
      if (popOut) {
        openApp('toolbox', toolId);
      } else {
        openApp('toolbox');
      }
    });
    const offPalette = eventBus.on('palette.open', ({ prefix }) => {
      setPaletteInitialQuery(prefix ?? '');
      setPaletteOpen(true);
    });
    const offHome = eventBus.on('home.show', () => minimizeAll());
    const offConsole = eventBus.on('console.openCommand', (payload) =>
      setLastConsoleHandoff(payload),
    );
    const offNotif = eventBus.on('notification.push', (n) =>
      pushToast({ title: n.title, description: n.description, tone: n.tone ?? 'info' }),
    );
    return () => {
      offOpen();
      offToolOpen();
      offPalette();
      offHome();
      offConsole();
      offNotif();
    };
  }, [openApp, minimizeAll]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const bindings = useShortcutStore.getState().bindings;
      const matched = matchShortcutEvent(e, bindings);
      if (!matched) return;

      if (matched === 'palette.open') {
        e.preventDefault();
        setPaletteInitialQuery('');
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (paletteOpen) return;

      if (matched === 'ask.focus') {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
        const visibleCount = useLayoutStore
          .getState()
          .windows.filter(
            (w) => w.workspaceId === useLayoutStore.getState().activeWorkspaceId && !w.minimized,
          ).length;
        if (visibleCount === 0) {
          window.dispatchEvent(new CustomEvent('soren:focus-ask'));
        }
        return;
      }

      if (matched === 'home.show') {
        e.preventDefault();
        minimizeAll();
        return;
      }

      if (matched.startsWith('workspace.')) {
        const idx = Number(matched.split('.')[1]);
        if (idx >= 1 && idx <= 9) {
          e.preventDefault();
          switchWorkspaceByIndex(idx);
        }
        return;
      }

      const focusedId = useLayoutStore.getState().focusedWindowId;
      if (!focusedId) return;
      if (matched === 'window.close') {
        e.preventDefault();
        closeWindow(focusedId);
      } else if (matched === 'window.minimize') {
        e.preventDefault();
        minimizeWindow(focusedId);
      } else if (matched === 'window.fullscreen') {
        e.preventDefault();
        toggleFullscreen(focusedId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    paletteOpen,
    minimizeAll,
    switchWorkspaceByIndex,
    closeWindow,
    minimizeWindow,
    toggleFullscreen,
  ]);

  const handleSplashComplete = React.useCallback(() => {
    setSplashOpen(false);
  }, []);

  const visibleWorkspaceWindows = windows.filter(
    (w) => w.workspaceId === activeWorkspaceId && !w.minimized,
  );

  return (
    <TooltipProvider>
      <div
        data-testid="soren-desktop"
        data-active-workspace={activeWorkspaceId}
        data-active-raf={activeRafCount}
        data-pointer-listeners={canvasPointerListeners}
        data-webgl-contexts={webglContextsAlive}
        data-loop-mode={homeLoopMode}
        data-timings={JSON.stringify(homeTimings)}
        className="relative w-screen h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]"
      >
        {/* SVG displacement filter used by [data-glass='liquid'] surfaces */}
        <svg className="sr-only" aria-hidden="true" width="0" height="0">
          <defs>
            <filter id="soren-liquid-glass" x="0%" y="0%" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.015"
                numOctaves="2"
                result="noise"
              />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="4" />
            </filter>
          </defs>
        </svg>

        {/* Ambient wallpaper glow layer (visible when Home Layer is Off) */}
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[var(--z-wallpaper)] pointer-events-none overflow-hidden"
        >
          <div
            className="absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full blur-3xl opacity-90"
            style={{ background: 'radial-gradient(circle, var(--bg-glow-1), transparent 70%)' }}
          />
          <div
            className="absolute top-1/3 right-[-8%] w-[560px] h-[560px] rounded-full blur-3xl opacity-85"
            style={{ background: 'radial-gradient(circle, var(--bg-glow-2), transparent 70%)' }}
          />
        </div>

        <HomeLayer splashActive={splashOpen} onAskRevealChange={setAskRevealed} />
        <AskBar
          visible={!splashOpen && visibleWorkspaceWindows.length === 0}
          revealed={askRevealed}
        />

        <TopBar />
        <WindowManager />
        <Dock />
        <CommandPalette
          open={paletteOpen}
          initialQuery={paletteInitialQuery}
          onOpenChange={setPaletteOpen}
        />
        <NotificationCenter />
        <ToastViewport />
        <FocusScreenOverlay />

        {themeLoaded && (
          <LogoReveal
            open={splashOpen}
            onComplete={handleSplashComplete}
            animation={animation}
            glass={glass}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
