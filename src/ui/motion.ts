import type { Transition } from 'motion/react';
import type { AnimationLevel } from '@/contract';

export function getMotionTransition(
  animation: AnimationLevel,
  kind: 'fast' | 'base' | 'spring' = 'base',
): Transition {
  if (animation === 'off') {
    return { duration: 0 };
  }
  if (animation === 'reduced') {
    return { duration: 0.1, ease: [0.16, 1, 0.3, 1] };
  }
  if (kind === 'fast') {
    return { duration: 0.12, ease: [0.16, 1, 0.3, 1] };
  }
  if (kind === 'spring') {
    return { type: 'spring', stiffness: 380, damping: 30, mass: 0.85 };
  }
  return { duration: 0.22, ease: [0.16, 1, 0.3, 1] };
}

export function prefersSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function effectiveAnimationLevel(setting: AnimationLevel): AnimationLevel {
  if (setting === 'off') return 'off';
  if (prefersSystemReducedMotion()) {
    return 'reduced';
  }
  return setting;
}
