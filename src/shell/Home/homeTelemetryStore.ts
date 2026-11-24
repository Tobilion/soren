import { create } from 'zustand';
import type { HomeDensity } from '@/contract';

export type GovernorLevel = HomeDensity | 'static';
export type HomeLoopMode = 'home' | 'ambient' | 'stopped' | 'reduced';

export interface HomeIntroTimings {
  splashEndedAt: number | null;
  introStartedAt: number | null;
  firstParticleAssembledAt: number | null;
  wordCompleteAt: number | null;
  askVisibleAt: number | null;
}

interface HomeTelemetryStore {
  particleCount: number;
  fps: number;
  governorLevel: GovernorLevel;
  autoReduced: boolean;
  loopMode: HomeLoopMode;
  activeRafCount: number;
  canvasPointerListeners: number;
  webglContextsAlive: number;
  timings: HomeIntroTimings;
  setParticleMetrics: (patch: {
    particleCount?: number;
    fps?: number;
    governorLevel?: GovernorLevel;
    autoReduced?: boolean;
    loopMode?: HomeLoopMode;
  }) => void;
  setActiveRafCount: (count: number) => void;
  setCanvasPointerListeners: (count: number) => void;
  setWebglContextsAlive: (count: number) => void;
  markTiming: (key: keyof HomeIntroTimings, value: number | null) => void;
  resetTimings: () => void;
}

const EMPTY_TIMINGS: HomeIntroTimings = {
  splashEndedAt: null,
  introStartedAt: null,
  firstParticleAssembledAt: null,
  wordCompleteAt: null,
  askVisibleAt: null,
};

export const useHomeTelemetryStore = create<HomeTelemetryStore>((set) => ({
  particleCount: 0,
  fps: 0,
  governorLevel: 'medium',
  autoReduced: false,
  loopMode: 'stopped',
  activeRafCount: 0,
  canvasPointerListeners: 0,
  webglContextsAlive: 0,
  timings: { ...EMPTY_TIMINGS },

  setParticleMetrics: (patch) => set((state) => ({ ...state, ...patch })),
  setActiveRafCount: (activeRafCount) => set({ activeRafCount }),
  setCanvasPointerListeners: (canvasPointerListeners) => set({ canvasPointerListeners }),
  setWebglContextsAlive: (webglContextsAlive) => set({ webglContextsAlive }),
  markTiming: (key, value) =>
    set((state) => ({
      timings: { ...state.timings, [key]: value },
    })),
  resetTimings: () => set({ timings: { ...EMPTY_TIMINGS } }),
}));
