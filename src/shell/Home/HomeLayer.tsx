import React from 'react';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import { useLayoutStore } from '@/shell/layout/layoutStore';
import { useThemeStore } from '@/shell/theme/themeStore';
import { prefersSystemReducedMotion } from '@/ui/motion';
import {
  attachHomePointerListeners,
  buildParticlesForViewport,
  DEFAULT_HOME_PALETTE,
  drawParticleCanvas,
  readHomePaletteFromDom,
  resetParticlesToVortex,
  settleParticlesHome,
  waitForHomeFontsReady,
  type HomePalette,
} from './homeCanvasHelpers';
import { useHomeTelemetryStore, type GovernorLevel, type HomeLoopMode } from './homeTelemetryStore';
import { resolveParticleCap, type Particle } from './particleEngine';
import { useHomeIntroEvents, useHomeParticleLoop } from './useHomeParticleLoop';

export interface HomeLayerProps {
  splashActive: boolean;
  onAskRevealChange: (revealed: boolean) => void;
}

export function HomeLayer({
  splashActive,
  onAskRevealChange,
}: HomeLayerProps): React.ReactElement | null {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [canvasSupported, setCanvasSupported] = React.useState(true);
  const [tabHidden, setTabHidden] = React.useState(
    () => typeof document !== 'undefined' && document.hidden,
  );
  const [fontsReady, setFontsReady] = React.useState(false);

  const settings = useThemeStore((s) => s.settings);
  const markHomeIntroPlayed = useThemeStore((s) => s.markHomeIntroPlayed);
  const windows = useLayoutStore((s) => s.windows);
  const activeWorkspaceId = useLayoutStore((s) => s.activeWorkspaceId);
  const throttleCpu = useMockControlsStore((s) => s.throttleCpu);

  const visibleWindows = windows.filter((w) => w.workspaceId === activeWorkspaceId && !w.minimized);
  const hasVisibleWindows = visibleWindows.length > 0;
  const hasFullscreenWindow = visibleWindows.some((w) => w.mode === 'fullscreen');
  const osReduced = prefersSystemReducedMotion();

  const governorLevel = useHomeTelemetryStore((s) => s.governorLevel);
  const loopModeTelemetry = useHomeTelemetryStore((s) => s.loopMode);
  const particleCountTelemetry = useHomeTelemetryStore((s) => s.particleCount);
  const setParticleMetrics = useHomeTelemetryStore((s) => s.setParticleMetrics);
  const setActiveRafCount = useHomeTelemetryStore((s) => s.setActiveRafCount);
  const setCanvasPointerListeners = useHomeTelemetryStore((s) => s.setCanvasPointerListeners);
  const markTiming = useHomeTelemetryStore((s) => s.markTiming);

  const particlesRef = React.useRef<Particle[]>([]);
  const paletteRef = React.useRef<HomePalette>(DEFAULT_HOME_PALETTE);
  const sizeRef = React.useRef({ w: 0, h: 0 });
  const introStartRef = React.useRef(0);
  const lastFrameRef = React.useRef(0);
  const lastAmbientDrawRef = React.useRef(0);
  const revealedRef = React.useRef(false);
  const firstAssembledMarkedRef = React.useRef(false);
  const wordCompleteMarkedRef = React.useRef(false);
  const pointerRef = React.useRef({ mx: -999, my: -999 });
  const prevSplashRef = React.useRef(splashActive);
  const initIntroPlayedRef = React.useRef(false);

  const isStopped =
    splashActive ||
    settings.homeLayer === 'off' ||
    hasFullscreenWindow ||
    tabHidden ||
    settings.animation === 'off';

  const isReducedMode =
    osReduced ||
    settings.animation === 'reduced' ||
    settings.homeLayer === 'static' ||
    governorLevel === 'static';

  const effectiveLoopMode: HomeLoopMode = isStopped
    ? 'stopped'
    : isReducedMode
      ? 'reduced'
      : hasVisibleWindows
        ? 'ambient'
        : 'home';

  const effectiveLoopRef = React.useRef(effectiveLoopMode);
  const settingsRef = React.useRef(settings);
  const governorRef = React.useRef<GovernorLevel>(governorLevel);
  const throttleRef = React.useRef(throttleCpu);
  const onRevealRef = React.useRef(onAskRevealChange);

  React.useEffect(() => {
    effectiveLoopRef.current = effectiveLoopMode;
    settingsRef.current = settings;
    governorRef.current = governorLevel;
    throttleRef.current = throttleCpu;
    onRevealRef.current = onAskRevealChange;
  });

  const drawFrame = React.useCallback(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!ctx) return;
    drawParticleCanvas(
      ctx,
      sizeRef.current.w,
      sizeRef.current.h,
      paletteRef.current,
      particlesRef.current,
    );
  }, []);

  const revealAsk = React.useCallback(
    (instant = false) => {
      if (revealedRef.current) return;
      revealedRef.current = true;
      markTiming('askVisibleAt', performance.now());
      onRevealRef.current(true);
      if (instant) {
        settleParticlesHome(particlesRef.current);
      }
    },
    [markTiming],
  );

  const rebuildParticles = React.useCallback(
    (settleImmediately: boolean) => {
      const cv = canvasRef.current;
      const ctx = cv?.getContext('2d');
      if (!cv || !ctx) {
        if (cv) setCanvasSupported(false);
        return;
      }

      const rect = cv.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || window.innerWidth));
      const h = Math.max(300, Math.round(rect.height || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w, h };

      const cap = resolveParticleCap(settingsRef.current.homeDensity, governorRef.current);
      const next = buildParticlesForViewport(w, h, cap);
      if (settleImmediately) {
        settleParticlesHome(next);
      }
      particlesRef.current = next;
      setParticleMetrics({ particleCount: next.length });
      drawFrame();
    },
    [drawFrame, setParticleMetrics],
  );

  const startIntroSequence = React.useCallback(
    (playAnimation: boolean) => {
      const now = performance.now();
      firstAssembledMarkedRef.current = false;
      wordCompleteMarkedRef.current = false;

      if (!playAnimation || isReducedMode) {
        introStartRef.current = now - 60_000;
        lastFrameRef.current = now;
        settleParticlesHome(particlesRef.current);
        revealedRef.current = false;
        markTiming('introStartedAt', now);
        markTiming('firstParticleAssembledAt', now);
        markTiming('wordCompleteAt', now);
        revealAsk(true);
        drawFrame();
        return;
      }

      resetParticlesToVortex(particlesRef.current, sizeRef.current.w, sizeRef.current.h);
      revealedRef.current = false;
      onRevealRef.current(false);
      introStartRef.current = now;
      lastFrameRef.current = now;
      markTiming('introStartedAt', now);
      markTiming('firstParticleAssembledAt', null);
      markTiming('wordCompleteAt', null);
      markTiming('askVisibleAt', null);
    },
    [drawFrame, isReducedMode, markTiming, revealAsk],
  );

  React.useEffect(() => {
    if (!useHomeTelemetryStore.getState().autoReduced) {
      setParticleMetrics({ governorLevel: settings.homeDensity });
    }
  }, [settings.homeDensity, setParticleMetrics]);

  React.useEffect(() => waitForHomeFontsReady(() => setFontsReady(true)), []);

  React.useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  React.useEffect(() => {
    if (prevSplashRef.current && !splashActive) {
      markTiming('splashEndedAt', performance.now());
    }
    prevSplashRef.current = splashActive;
  }, [splashActive, markTiming]);

  React.useEffect(() => {
    paletteRef.current = readHomePaletteFromDom();
    if (particlesRef.current.length > 0 && settings.homeLayer !== 'off') {
      drawFrame();
    }
  }, [settings.themeId, settings.accentId, settings.customTheme, settings.homeLayer, drawFrame]);

  React.useEffect(() => {
    if (!fontsReady || splashActive || settings.homeLayer === 'off') return;
    paletteRef.current = readHomePaletteFromDom();
    if (particlesRef.current.length === 0) {
      rebuildParticles(false);
    }

    if (!initIntroPlayedRef.current) {
      initIntroPlayedRef.current = true;
      const todayIso = new Date().toISOString().slice(0, 10);
      const shouldPlay =
        settings.homeIntro === 'always' ||
        (settings.homeIntro === 'daily' && settings.homeLastIntroDate !== todayIso);

      if (shouldPlay && settings.homeLayer === 'particles' && !isReducedMode) {
        if (settings.homeIntro === 'daily') {
          markHomeIntroPlayed(todayIso);
        }
        startIntroSequence(true);
      } else {
        startIntroSequence(false);
      }
    }
  }, [
    fontsReady,
    splashActive,
    settings.homeLayer,
    settings.homeIntro,
    settings.homeLastIntroDate,
    isReducedMode,
    rebuildParticles,
    markHomeIntroPlayed,
    startIntroSequence,
  ]);

  React.useEffect(() => {
    if (
      !fontsReady ||
      splashActive ||
      settings.homeLayer === 'off' ||
      !initIntroPlayedRef.current
    ) {
      return;
    }
    rebuildParticles(revealedRef.current);
  }, [
    settings.homeDensity,
    governorLevel,
    fontsReady,
    splashActive,
    settings.homeLayer,
    rebuildParticles,
  ]);

  React.useEffect(() => {
    if (settings.homeLayer === 'off') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (canvasRef.current && !splashActive) rebuildParticles(revealedRef.current);
      }, 200);
    };
    window.addEventListener('resize', onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [settings.homeLayer, splashActive, rebuildParticles]);

  React.useEffect(() => {
    const cv = canvasRef.current;
    const shouldAttach =
      Boolean(cv) &&
      !splashActive &&
      settings.homeLayer === 'particles' &&
      settings.homeMouse !== 'off' &&
      !isReducedMode &&
      canvasSupported;

    if (!cv || !shouldAttach) {
      pointerRef.current = { mx: -999, my: -999 };
      setCanvasPointerListeners(0);
      return;
    }

    return attachHomePointerListeners(cv, pointerRef, setCanvasPointerListeners);
  }, [
    splashActive,
    settings.homeLayer,
    settings.homeMouse,
    isReducedMode,
    canvasSupported,
    setCanvasPointerListeners,
  ]);

  useHomeIntroEvents({
    splashActive,
    homeLayerSetting: settings.homeLayer,
    particlesRef,
    sizeRef,
    introStartRef,
    revealedRef,
    settingsRef,
    revealAsk,
    drawFrame,
    rebuildParticles,
    startIntroSequence,
  });

  useHomeParticleLoop({
    effectiveLoopMode,
    homeLayerSetting: settings.homeLayer,
    canvasSupported,
    fontsReady,
    particlesRef,
    sizeRef,
    introStartRef,
    lastFrameRef,
    lastAmbientDrawRef,
    revealedRef,
    firstAssembledMarkedRef,
    wordCompleteMarkedRef,
    pointerRef,
    effectiveLoopRef,
    settingsRef,
    governorRef,
    throttleRef,
    onRevealRef,
    drawFrame,
    revealAsk,
    markTiming,
    setActiveRafCount,
    setParticleMetrics,
  });

  if (settings.homeLayer === 'off') return null;

  if (!canvasSupported) {
    return (
      <div
        aria-hidden="true"
        data-testid="home-canvas-fallback"
        data-loop-mode="reduced"
        className="fixed inset-0 z-[var(--z-home)] pointer-events-none flex items-start justify-center pt-[24vh] bg-[var(--bg)]"
      >
        <span className="font-sans font-bold tracking-tight text-[clamp(3.5rem,14vw,9rem)] text-[var(--heading)] select-none">
          SOREN
        </span>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="home-canvas"
      data-loop-mode={loopModeTelemetry}
      data-governor={governorLevel}
      data-particle-count={particleCountTelemetry}
      className="fixed inset-0 z-[var(--z-home)] w-full h-full block"
    />
  );
}
