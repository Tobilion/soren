import React from 'react';
import type { HomeMouseMode } from '@/contract';
import { eventBus } from '@/core/eventBus';
import {
  evaluateGovernorWindow,
  pulseParticlesOutward,
  settleParticlesHome,
} from './homeCanvasHelpers';
import { type GovernorLevel, type HomeLoopMode } from './homeTelemetryStore';
import {
  ASK_REVEAL_DELAY_MS,
  INTRO_ASSEMBLE_MS,
  stepParticles,
  type Particle,
} from './particleEngine';

export interface HomeLoopHookArgs {
  effectiveLoopMode: HomeLoopMode;
  homeLayerSetting: 'particles' | 'static' | 'off';
  canvasSupported: boolean;
  fontsReady: boolean;
  particlesRef: React.MutableRefObject<Particle[]>;
  sizeRef: React.MutableRefObject<{ w: number; h: number }>;
  introStartRef: React.MutableRefObject<number>;
  lastFrameRef: React.MutableRefObject<number>;
  lastAmbientDrawRef: React.MutableRefObject<number>;
  revealedRef: React.MutableRefObject<boolean>;
  firstAssembledMarkedRef: React.MutableRefObject<boolean>;
  wordCompleteMarkedRef: React.MutableRefObject<boolean>;
  pointerRef: React.MutableRefObject<{ mx: number; my: number }>;
  effectiveLoopRef: React.MutableRefObject<HomeLoopMode>;
  settingsRef: React.MutableRefObject<{
    homeMouse: HomeMouseMode;
    homeIdleMotion: boolean;
  }>;
  governorRef: React.MutableRefObject<GovernorLevel>;
  throttleRef: React.MutableRefObject<boolean>;
  onRevealRef: React.MutableRefObject<(revealed: boolean) => void>;
  drawFrame: () => void;
  revealAsk: (instant?: boolean) => void;
  markTiming: (
    key:
      | 'splashEndedAt'
      | 'introStartedAt'
      | 'firstParticleAssembledAt'
      | 'wordCompleteAt'
      | 'askVisibleAt',
    value: number | null,
  ) => void;
  setActiveRafCount: (count: number) => void;
  setParticleMetrics: (patch: {
    fps?: number;
    loopMode?: HomeLoopMode;
    governorLevel?: GovernorLevel;
    autoReduced?: boolean;
  }) => void;
}

export function useHomeParticleLoop(args: HomeLoopHookArgs): void {
  const {
    effectiveLoopMode,
    homeLayerSetting,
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
  } = args;

  const rafRef = React.useRef<number>(0);
  const governorSampleRef = React.useRef({
    sumMs: 0,
    slowFrames: 0,
    frames: 0,
    windowStart: 0,
    slowWindows: 0,
  });
  const governorToastedRef = React.useRef(false);

  React.useEffect(() => {
    setParticleMetrics({ loopMode: effectiveLoopMode });
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      setActiveRafCount(0);
    }

    if (effectiveLoopMode === 'stopped' || !canvasSupported || !fontsReady) {
      if (homeLayerSetting === 'off') onRevealRef.current(true);
      return;
    }

    if (effectiveLoopMode === 'reduced') {
      settleParticlesHome(particlesRef.current);
      revealAsk(true);
      drawFrame();
      setParticleMetrics({ fps: 0 });
      return;
    }

    const startNow = performance.now();
    lastFrameRef.current = startNow;
    lastAmbientDrawRef.current = startNow;
    governorSampleRef.current = {
      sumMs: 0,
      slowFrames: 0,
      frames: 0,
      windowStart: startNow,
      slowWindows: 0,
    };

    const tick = (now: number) => {
      const mode = effectiveLoopRef.current;
      if (mode === 'stopped' || mode === 'reduced') {
        rafRef.current = 0;
        setActiveRafCount(0);
        return;
      }
      if (mode === 'ambient' && now - lastAmbientDrawRef.current < 33) {
        rafRef.current = requestAnimationFrame(tick);
        setActiveRafCount(1);
        return;
      }

      const rawDt = Math.max(1, now - lastFrameRef.current);
      lastFrameRef.current = now;
      lastAmbientDrawRef.current = now;
      const workStart = performance.now();

      const t = now - introStartRef.current;
      const stepRes = stepParticles(particlesRef.current, {
        t,
        dtMs: rawDt,
        width: sizeRef.current.w,
        height: sizeRef.current.h,
        mouseMode: settingsRef.current.homeMouse,
        mx: pointerRef.current.mx,
        my: pointerRef.current.my,
        ambient: mode === 'ambient',
        idleMotion: settingsRef.current.homeIdleMotion,
      });

      if (stepRes.anyJustAssembled && !firstAssembledMarkedRef.current) {
        firstAssembledMarkedRef.current = true;
        markTiming('firstParticleAssembledAt', now);
      }
      if (stepRes.allAssembled && !wordCompleteMarkedRef.current) {
        wordCompleteMarkedRef.current = true;
        markTiming('wordCompleteAt', now);
      }
      if (!revealedRef.current && t > INTRO_ASSEMBLE_MS + ASK_REVEAL_DELAY_MS) {
        revealAsk(false);
      }

      drawFrame();
      const workMs = performance.now() - workStart;
      evaluateGovernorWindow({
        now,
        rawDt,
        workMs,
        ambient: mode === 'ambient',
        throttled: throttleRef.current,
        sample: governorSampleRef.current,
        currentGovernor: governorRef.current,
        toastedRef: governorToastedRef,
        setMetrics: setParticleMetrics,
      });

      rafRef.current = requestAnimationFrame(tick);
      setActiveRafCount(1);
    };

    rafRef.current = requestAnimationFrame(tick);
    setActiveRafCount(1);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      setActiveRafCount(0);
    };
  }, [
    effectiveLoopMode,
    canvasSupported,
    fontsReady,
    homeLayerSetting,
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
  ]);
}

export function useHomeIntroEvents(opts: {
  splashActive: boolean;
  homeLayerSetting: 'particles' | 'static' | 'off';
  particlesRef: React.MutableRefObject<Particle[]>;
  sizeRef: React.MutableRefObject<{ w: number; h: number }>;
  introStartRef: React.MutableRefObject<number>;
  revealedRef: React.MutableRefObject<boolean>;
  settingsRef: React.MutableRefObject<{ homeLayer: 'particles' | 'static' | 'off' }>;
  revealAsk: (instant?: boolean) => void;
  drawFrame: () => void;
  rebuildParticles: (settleImmediately: boolean) => void;
  startIntroSequence: (playAnimation: boolean) => void;
}): void {
  const {
    splashActive,
    homeLayerSetting,
    particlesRef,
    sizeRef,
    introStartRef,
    revealedRef,
    settingsRef,
    revealAsk,
    drawFrame,
    rebuildParticles,
    startIntroSequence,
  } = opts;

  React.useEffect(() => {
    if (splashActive || homeLayerSetting === 'off') return;
    const skipIntro = () => {
      if (!revealedRef.current && particlesRef.current.length > 0) {
        introStartRef.current = performance.now() - 60_000;
        revealAsk(true);
        drawFrame();
      }
    };
    window.addEventListener('keydown', skipIntro);
    window.addEventListener('pointerdown', skipIntro);
    return () => {
      window.removeEventListener('keydown', skipIntro);
      window.removeEventListener('pointerdown', skipIntro);
    };
  }, [
    splashActive,
    homeLayerSetting,
    particlesRef,
    introStartRef,
    revealedRef,
    revealAsk,
    drawFrame,
  ]);

  React.useEffect(() => {
    const offReplay = eventBus.on('home.replayIntro', () => {
      if (settingsRef.current.homeLayer === 'off') return;
      if (particlesRef.current.length === 0) rebuildParticles(false);
      startIntroSequence(true);
    });
    const offPulse = eventBus.on('home.pulse', () => {
      pulseParticlesOutward(particlesRef.current, sizeRef.current.w, sizeRef.current.h);
    });
    return () => {
      offReplay();
      offPulse();
    };
  }, [particlesRef, sizeRef, settingsRef, rebuildParticles, startIntroSequence]);
}
