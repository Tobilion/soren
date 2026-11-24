import React from 'react';
import { Flame, Layers, Play } from 'lucide-react';
import type { WidgetProps } from '@/contract';
import { nowMs } from '@/core/clock';
import { eventBus } from '@/core/eventBus';
import { getDailyFocusMinutesMap } from '@/core/study/studyStatsProvider';
import { Button } from '@/ui/primitives';
import { computeStudyStreak } from './logic/stats';
import { useFlashcardsStore } from './flashcardsStore';

export function FlashcardsWidget(_props: WidgetProps): React.ReactElement {
  const cards = useFlashcardsStore((s) => s.cards);
  const reviewLog = useFlashcardsStore((s) => s.reviewLog);
  const loadState = useFlashcardsStore((s) => s.loadState);
  const load = useFlashcardsStore((s) => s.load);
  const startSession = useFlashcardsStore((s) => s.startSession);

  React.useEffect(() => {
    if (loadState === 'idle') void load();
  }, [loadState, load]);

  const now = nowMs();
  const dueCount = cards.filter((c) => !c.suspended && c.dueAt <= now).length;
  const streak = computeStudyStreak(reviewLog, getDailyFocusMinutesMap(), now);

  return (
    <div className="h-full flex flex-col justify-between p-3 gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
          <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Spaced Review</span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-[var(--warn)]">
          <Flame className="w-3.5 h-3.5" /> {streak}d
        </span>
      </div>
      <div>
        <div className="text-2xl font-serif-display font-semibold tabular-nums text-[var(--heading)]">
          {dueCount}
        </div>
        <div className="text-xs text-[var(--text-muted)]">
          {dueCount === 1 ? 'card due today' : 'cards due today'}
        </div>
      </div>
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          startSession({ scopeNodeId: null, cramMode: dueCount === 0 });
          eventBus.emit('window.open', { appId: 'flashcards' });
        }}
      >
        <Play className="w-3.5 h-3.5 mr-1" /> {dueCount > 0 ? 'Review Due' : 'Practice Deck'}
      </Button>
    </div>
  );
}
