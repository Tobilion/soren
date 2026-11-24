import React from 'react';
import { eventBus } from '@/core/eventBus';
import { LogoReveal } from '@/shell/Splash/LogoReveal';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Button } from '@/ui/primitives';

export function AboutPage(): React.ReactElement {
  const animation = useThemeStore((s) => s.settings.animation);
  const glass = useThemeStore((s) => s.settings.glass);
  const [replayKey, setReplayKey] = React.useState(0);

  const handleReplayHomeIntro = () => {
    eventBus.emit('home.show', { source: 'command' });
    eventBus.emit('home.replayIntro', { source: 'settings' });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
            About Soren
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Offline-first modular desktop shell. Click the mark below to replay the launch reveal.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={handleReplayHomeIntro}>
          Replay Home intro
        </Button>
      </div>

      <button
        type="button"
        onClick={() => setReplayKey((k) => k + 1)}
        aria-label="Replay Soren logo reveal"
        className="w-full text-left cursor-pointer rounded-[var(--radius-md)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2"
      >
        <LogoReveal
          key={replayKey}
          open={true}
          forceShow={true}
          inline={true}
          animation={animation}
          glass={glass}
          onComplete={() => {}}
        />
      </button>

      <div className="text-xs text-[var(--text-muted)] space-y-1">
        <p>Stage A Prototype · Phase 4 (Flashcards, Toolbox & Dock, Focus & Timers, Calendar)</p>
        <p>Zero external network dependencies · Bundled Fontsource typography</p>
      </div>
    </div>
  );
}
