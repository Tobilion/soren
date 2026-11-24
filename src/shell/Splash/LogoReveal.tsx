import React from 'react';
import { motion } from 'motion/react';
import { GlassIconReveal } from '@/vendor/liquid-glass-logo-reveal';
import { cn } from '@/lib/utils';
import { SOREN_MARK_SVG } from '@/shell/brand/soren-mark.svg';
import { getActiveThemeFile } from '@/shell/theme/ThemeEngine';
import { resolveAccentPair } from '@/shell/theme/presets';
import { useThemeStore } from '@/shell/theme/themeStore';
import { useHomeTelemetryStore } from '@/shell/Home/homeTelemetryStore';
import { effectiveAnimationLevel } from '@/ui/motion';
import type { AnimationLevel, AppearanceSettings, GlassTier } from '@/contract';

export interface LogoRevealProps {
  open: boolean;
  onComplete: () => void;
  animation: AnimationLevel;
  glass: GlassTier;
  /** Force replay even if animation/glass would normally skip on initial boot */
  forceShow?: boolean;
  /** Optional inline preview mode (e.g. Settings -> About or /gallery) */
  inline?: boolean;
  className?: string;
}

export function hasWebGL2Support(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function normalizeCssColorToHex(raw: string, fallback: string): string {
  const value = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) {
    return value;
  }
  const shortMatch = value.match(/^#([0-9a-fA-F]{3})$/);
  if (shortMatch?.[1]) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const rgbMatch = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (rgbMatch) {
    const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${toHex(Number(rgbMatch[1]))}${toHex(Number(rgbMatch[2]))}${toHex(Number(rgbMatch[3]))}`;
  }
  return fallback;
}

function resolveRevealColors(settings: AppearanceSettings): {
  look: 'light' | 'dark';
  background: string;
  logoColor: string;
  plateColor: string;
} {
  const theme = getActiveThemeFile(settings);
  const accentPair = resolveAccentPair(settings.themeId, settings.accentId, theme.look);

  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') {
    return {
      look: theme.look,
      background: theme.tokens.bg,
      logoColor: accentPair.accent,
      plateColor: theme.tokens.bg,
    };
  }

  const computed = getComputedStyle(document.documentElement);
  const bgHex = normalizeCssColorToHex(computed.getPropertyValue('--bg'), theme.tokens.bg);
  const accentHex = normalizeCssColorToHex(
    computed.getPropertyValue('--accent'),
    accentPair.accent,
  );
  const surfaceHex = normalizeCssColorToHex(
    computed.getPropertyValue('--surface'),
    theme.tokens.surface,
  );

  return {
    look: theme.look,
    background: bgHex,
    logoColor: accentHex,
    plateColor: theme.look === 'dark' ? surfaceHex : bgHex,
  };
}

function LogoRevealStage({
  onComplete,
  animation,
  inline,
  className,
}: {
  onComplete: () => void;
  animation: AnimationLevel;
  inline: boolean;
  className?: string;
}): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);
  const themeLoaded = useThemeStore((s) => s.loaded);

  const [webglAvailable] = React.useState<boolean>(() => hasWebGL2Support());
  const [fadingOut, setFadingOut] = React.useState(false);
  const completedRef = React.useRef(false);
  const onCompleteRef = React.useRef(onComplete);

  React.useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const colors = React.useMemo(() => {
    void themeLoaded;
    return resolveRevealColors(settings);
  }, [settings, themeLoaded]);

  const effectiveAnim = effectiveAnimationLevel(animation);

  const finish = React.useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  React.useEffect(() => {
    if (!webglAvailable) return;
    useHomeTelemetryStore.getState().setWebglContextsAlive(1);
    return () => {
      useHomeTelemetryStore.getState().setWebglContextsAlive(0);
    };
  }, [webglAvailable]);

  React.useEffect(() => {
    if (inline) return;

    let fadeStartMs = 420;
    let totalMs = 600;
    if (webglAvailable) {
      if (effectiveAnim === 'reduced') {
        fadeStartMs = 700;
        totalMs = 900;
      } else {
        // GlassIconReveal with tuning { present: 1.0, glide: 1.2 } completes at present + 1.1s = 2.1s
        fadeStartMs = 1950;
        totalMs = 2160;
      }
    }

    const fadeTimer = window.setTimeout(() => setFadingOut(true), fadeStartMs);
    const doneTimer = window.setTimeout(() => finish(), totalMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [inline, webglAvailable, effectiveAnim, finish]);

  React.useEffect(() => {
    if (inline) return;
    const handleKey = () => finish();
    window.addEventListener('keydown', handleKey, { once: true });
    return () => window.removeEventListener('keydown', handleKey);
  }, [inline, finish]);

  return (
    <div
      role={inline ? 'img' : 'dialog'}
      aria-label="Soren launch reveal"
      onClick={inline ? undefined : finish}
      className={cn(
        inline
          ? 'relative flex items-center justify-center w-full h-56 rounded-[var(--radius-md)] border border-[var(--border)] overflow-hidden'
          : 'fixed inset-0 z-[var(--z-splash)] flex flex-col items-center justify-center select-none cursor-pointer',
        'bg-[var(--bg)] transition-opacity duration-[var(--dur-base)] ease-[var(--ease-out)]',
        fadingOut && !inline ? 'opacity-0 pointer-events-none' : 'opacity-100',
        className,
      )}
    >
      {webglAvailable ? (
        <div className="relative flex items-center justify-center w-full h-full">
          <GlassIconReveal
            logo={SOREN_MARK_SVG}
            look={colors.look}
            background={colors.background}
            logoColor={colors.logoColor}
            plateColor={colors.plateColor}
            loop={false}
            tuning={{ present: 1.0, glide: 1.2 }}
            label="Soren"
            className={inline ? 'w-full h-full' : 'w-[min(92vw,600px)] h-[min(82vh,600px)]'}
          />
          {!inline && (
            <p className="pointer-events-none fixed bottom-8 inset-x-0 text-center text-xs text-[var(--text-muted)]">
              Click or press any key to continue
            </p>
          )}
        </div>
      ) : (
        <motion.div
          initial={effectiveAnim === 'off' ? false : { opacity: 0, scale: 0.88 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={
            effectiveAnim === 'off'
              ? { duration: 0 }
              : { type: 'spring', stiffness: 260, damping: 24 }
          }
          className="relative flex flex-col items-center gap-5"
        >
          <div
            className={cn(
              'relative flex items-center justify-center w-24 h-24 rounded-[var(--radius-xl)]',
              'border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]',
            )}
          >
            <div
              className="w-12 h-12 text-[var(--accent)]"
              dangerouslySetInnerHTML={{ __html: SOREN_MARK_SVG }}
            />
          </div>
          <div className="text-center space-y-1">
            <p className="font-serif-display text-2xl font-semibold tracking-tight text-[var(--heading)]">
              Soren
            </p>
            {!inline && (
              <p className="text-xs text-[var(--text-muted)]">Click or press any key to continue</p>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}

export function LogoReveal({
  open,
  onComplete,
  animation,
  glass,
  forceShow = false,
  inline = false,
  className,
}: LogoRevealProps): React.ReactElement | null {
  const effectiveAnim = effectiveAnimationLevel(animation);
  const reduceTransparency = useThemeStore((s) => s.settings.reduceTransparency);
  const effectiveGlass: GlassTier = reduceTransparency ? 'off' : glass;
  const shouldSkip = !forceShow && (effectiveAnim === 'off' || effectiveGlass === 'off');

  React.useEffect(() => {
    if (open && shouldSkip) {
      onComplete();
    }
  }, [open, shouldSkip, onComplete]);

  if (!open || shouldSkip) return null;

  return (
    <LogoRevealStage
      onComplete={onComplete}
      animation={animation}
      inline={inline}
      className={className}
    />
  );
}
