import React from 'react';
import { Flame, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { nowMs } from '@/core/clock';
import { getDailyFocusMinutesMap } from '@/core/study/studyStatsProvider';
import { cn } from '@/lib/utils';
import type { FlashcardRating } from '@/services/flashcards/flashcards.types';
import { Badge, Button, EmptyState } from '@/ui/primitives';
import { renderFlashcardMarkdown } from './logic/markdown';
import { isCardLeech, previewNextIntervals } from '@/engines/studyflash/sm2';
import { build26WeekHeatmap, computeRetentionAndForecast, computeStudyStreak } from './logic/stats';
import { getBreadcrumbPath } from './logic/tree';
import { useFlashcardsStore } from './flashcardsStore';

const RATINGS: Array<{ rating: FlashcardRating; label: string; keyHint: string; toneClass: string }> = [
  { rating: 0, label: 'Again', keyHint: '1', toneClass: 'border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--surface-2)]' },
  { rating: 1, label: 'Hard', keyHint: '2', toneClass: 'border-[var(--warn)] text-[var(--warn)] hover:bg-[var(--surface-2)]' },
  { rating: 2, label: 'Good', keyHint: '3', toneClass: 'border-[var(--ok)] text-[var(--ok)] hover:bg-[var(--surface-2)]' },
  { rating: 3, label: 'Easy', keyHint: '4', toneClass: 'border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--surface-2)]' },
];

export function FlashcardsReviewStage({ compact }: { compact: boolean }): React.ReactElement {
  const nodes = useFlashcardsStore((s) => s.nodes);
  const cards = useFlashcardsStore((s) => s.cards);
  const reviewLog = useFlashcardsStore((s) => s.reviewLog);
  const settings = useFlashcardsStore((s) => s.settings);
  const selectedNodeId = useFlashcardsStore((s) => s.selectedNodeId);
  const cramMode = useFlashcardsStore((s) => s.cramMode);
  const session = useFlashcardsStore((s) => s.session);

  const startSession = useFlashcardsStore((s) => s.startSession);
  const flipCard = useFlashcardsStore((s) => s.flipCard);
  const rateCurrentCard = useFlashcardsStore((s) => s.rateCurrentCard);
  const undoLastRating = useFlashcardsStore((s) => s.undoLastRating);
  const closeSession = useFlashcardsStore((s) => s.closeSession);
  const setViewMode = useFlashcardsStore((s) => s.setViewMode);

  const currentNow = nowMs();
  const focusMinutesMap = getDailyFocusMinutesMap();
  const streakDays = React.useMemo(
    () => computeStudyStreak(reviewLog, focusMinutesMap, currentNow),
    [reviewLog, focusMinutesMap, currentNow],
  );
  const heatmap = React.useMemo(
    () => build26WeekHeatmap(reviewLog, focusMinutesMap, currentNow),
    [reviewLog, focusMinutesMap, currentNow],
  );
  const { retentionPercent, dueNext7Days } = React.useMemo(
    () => computeRetentionAndForecast(cards, reviewLog, currentNow),
    [cards, reviewLog, currentNow],
  );

  const currentCard = React.useMemo(() => {
    if (!session || session.finished) return null;
    const id = session.queueIds[session.currentIndex];
    return cards.find((c) => c.id === id) ?? null;
  }, [session, cards]);

  const intervals = React.useMemo(() => {
    if (!currentCard) return null;
    return previewNextIntervals(currentCard, {
      nowMs: currentNow,
      leechThreshold: settings.leechThreshold,
    });
  }, [currentCard, currentNow, settings.leechThreshold]);

  React.useEffect(() => {
    if (!session || session.finished || !currentCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        flipCard();
      } else if (session.flipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        rateCurrentCard((Number(e.key) - 1) as FlashcardRating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, currentCard, flipCard, rateCurrentCard]);

  const scopeTitle = selectedNodeId
    ? getBreadcrumbPath(nodes, selectedNodeId).map((n) => n.name).join(' / ') || 'Deck'
    : 'All Decks';

  const progressTotal = session ? Math.max(1, session.queueIds.length) : 1;
  const progressDone = session ? Math.min(session.currentIndex, progressTotal) : 0;
  const progressPct = Math.round((progressDone / progressTotal) * 100);
  const isDueToday = cards.filter((c) => !c.suspended && c.dueAt <= currentNow).length;

  return (
    <div className={cn('flex-1 min-h-0 flex gap-4 p-4 overflow-hidden', compact && 'flex-col overflow-y-auto')}>
      <div className="flex-1 min-w-0 min-h-0 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-serif-display text-base font-semibold text-[var(--heading)] truncate">
              {scopeTitle}
            </h2>
            {session?.cramMode && <Badge tone="warn">Cram (no schedule changes)</Badge>}
            {currentCard && isCardLeech(currentCard, settings.leechThreshold) && (
              <Badge tone="danger">Leech ({currentCard.lapses} lapses)</Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {session?.lastUndo && (
              <Button size="sm" variant="ghost" onClick={undoLastRating} data-testid="fc-undo-btn">
                <Undo2 className="w-3.5 h-3.5 mr-1" /> Undo
              </Button>
            )}
            {session && (
              <Button size="sm" variant="ghost" onClick={closeSession}>
                Exit
              </Button>
            )}
          </div>
        </div>

        {!session ? (
          <div className="flex-1 flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-6 text-center gap-4">
            <Sparkles className="w-8 h-8 text-[var(--accent)]" />
            <div className="space-y-1 max-w-sm">
              <p className="text-base font-semibold text-[var(--heading)]">
                {isDueToday > 0 ? `${isDueToday} card${isDueToday === 1 ? '' : 's'} due now` : 'All caught up'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Active scope: {scopeTitle}. Space to flip cards, keys 1–4 to rate recall.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="primary"
                data-testid="fc-start-review-btn"
                onClick={() => startSession({ scopeNodeId: selectedNodeId, cramMode })}
              >
                {isDueToday > 0 ? 'Start Due Review' : 'Practice All (Cram)'}
              </Button>
              <Button
                variant="secondary"
                data-testid="fc-cram-btn"
                onClick={() => startSession({ scopeNodeId: selectedNodeId, cramMode: true })}
              >
                Cram Mode
              </Button>
            </div>
          </div>
        ) : session.finished || !currentCard ? (
          <div
            data-testid="fc-session-summary"
            className="flex-1 flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-6 text-center gap-4"
          >
            {session.reviewedCount === 0 ? (
              <EmptyState
                title="No due cards in this deck"
                description="Everything scheduled here is already reviewed, or switch to Cram Mode to drill anyway."
                actionLabel="Study in Cram Mode"
                onAction={() => startSession({ scopeNodeId: session.scopeNodeId, cramMode: true })}
              />
            ) : (
              <>
                <h3 className="font-serif-display text-lg font-semibold text-[var(--heading)]">
                  Session Complete
                </h3>
                <div className="grid grid-cols-3 gap-3 w-full max-w-sm text-center">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <div className="text-lg font-semibold tabular-nums text-[var(--heading)]">{session.reviewedCount}</div>
                    <div className="text-xs text-[var(--text-muted)]">Reviewed</div>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <div className="text-lg font-semibold tabular-nums text-[var(--ok)]">
                      {Math.round((session.goodEasyCount / Math.max(1, session.reviewedCount)) * 100)}%
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">Good / Easy</div>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <div className="text-lg font-semibold tabular-nums text-[var(--danger)]">{session.againCount}</div>
                    <div className="text-xs text-[var(--text-muted)]">Lapses</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => startSession({ scopeNodeId: session.scopeNodeId, cramMode: true })}>
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Cram Deck
                  </Button>
                  <Button variant="secondary" onClick={() => setViewMode('library')}>
                    Browse Library
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Stacked Deck + 3D Flip Card Stage */}
            <div className="relative flex-1 min-h-[210px] flex items-center justify-center px-3 py-2">
              <div
                aria-hidden="true"
                className="absolute inset-x-8 top-4 bottom-0 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-2)] opacity-55 translate-y-2 scale-[0.96]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-6 top-3 bottom-1 rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface-2)] opacity-75 translate-y-1 scale-[0.98]"
              />
              <button
                type="button"
                data-testid="fc-card-stage"
                onClick={flipCard}
                aria-label={session.flipped ? 'Card answer shown. Press Space to show front.' : 'Card front shown. Press Space to flip.'}
                className="soren-flip-scene relative w-full h-full min-h-[196px] max-h-[300px] text-left cursor-pointer focus-visible:outline-2"
              >
                <div className={cn('soren-flip-inner', session.flipped && 'is-flipped')}>
                  {/* Front face */}
                  <div className="soren-flip-face rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] p-6 flex flex-col justify-between overflow-y-auto">
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                      <span>FRONT · Tap or press Space</span>
                      <span className="tabular-nums">Card {session.currentIndex + 1} of {session.queueIds.length}</span>
                    </div>
                    <div className="my-auto py-3 space-y-3">
                      <div
                        className="soren-prose font-serif-display text-lg text-[var(--heading)]"
                        dangerouslySetInnerHTML={{ __html: renderFlashcardMarkdown(currentCard.front) }}
                      />
                      {currentCard.frontImageDataUrl && (
                        <img src={currentCard.frontImageDataUrl} alt="Card prompt visual" className="max-h-28 rounded-[var(--radius-md)] object-contain" />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentCard.tags.map((tag) => (
                        <span key={tag} className="soren-tag-pill">#{tag}</span>
                      ))}
                    </div>
                  </div>

                  {/* Back face */}
                  <div className="soren-flip-face soren-flip-face--back rounded-[var(--radius-xl)] border border-[var(--accent)] bg-[var(--surface)] shadow-[var(--shadow-lg)] p-6 flex flex-col justify-between overflow-y-auto">
                    <div className="flex items-center justify-between text-xs text-[var(--accent)] font-medium">
                      <span>ANSWER</span>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        EF {currentCard.easeFactor.toFixed(2)} · Reps {currentCard.repetitions}
                      </span>
                    </div>
                    <div className="my-auto py-3 space-y-3">
                      <div
                        className="soren-prose text-sm text-[var(--text)]"
                        dangerouslySetInnerHTML={{ __html: renderFlashcardMarkdown(currentCard.back) }}
                      />
                      {currentCard.backImageDataUrl && (
                        <img src={currentCard.backImageDataUrl} alt="Card answer visual" className="max-h-28 rounded-[var(--radius-md)] object-contain" />
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">Rate recall: 1 Again · 2 Hard · 3 Good · 4 Easy</div>
                  </div>
                </div>
              </button>
            </div>

            {/* Bottom Rating Row */}
            <div className="flex items-center justify-center gap-2 pt-1">
              {!session.flipped ? (
                <Button variant="primary" size="lg" onClick={flipCard} data-testid="fc-flip-btn" className="min-w-[180px]">
                  Show Answer (Space)
                </Button>
              ) : (
                <div className="grid grid-cols-4 gap-2 w-full">
                  {RATINGS.map((r) => (
                    <button
                      key={r.rating}
                      type="button"
                      data-testid={`fc-rate-${r.rating}`}
                      onClick={() => rateCurrentCard(r.rating)}
                      className={cn(
                        'flex flex-col items-center justify-center min-h-[44px] px-2 py-1.5 rounded-[var(--radius-md)] border bg-[var(--surface)] transition-colors cursor-pointer',
                        r.toneClass,
                      )}
                    >
                      <span className="text-xs font-semibold">
                        {r.label} ({r.keyHint})
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {session.cramMode ? 'cram' : (intervals?.[r.rating]?.label ?? '')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right Analytics Rail: Progress + Streak + 26-week Heatmap + 7-day Forecast */}
      <aside className={cn('shrink-0 flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 overflow-y-auto', compact ? 'w-full' : 'w-60')}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text)]">
            <span>Session Progress</span>
            <span className="tabular-nums" data-testid="fc-progress-text">
              {session ? `${progressDone} / ${session.queueIds.length}` : `${isDueToday} due`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-[var(--dur-fast)]"
              style={{ width: `${session ? progressPct : 0}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[var(--warn)]" />
            <span className="text-xs text-[var(--text-muted)]">Streak</span>
          </div>
          <span className="text-sm font-semibold tabular-nums text-[var(--heading)]" data-testid="fc-streak-days">
            {streakDays} day{streakDays === 1 ? '' : 's'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Activity (26 wks)</span>
            <span className="tabular-nums">{retentionPercent}% pass</span>
          </div>
          <div
            data-testid="fc-heatmap-grid"
            className="grid grid-flow-col grid-rows-7 gap-[2px] w-fit max-w-full mx-auto"
            aria-label="26-week study activity heatmap"
          >
            {heatmap.map((cell) => (
              <span
                key={cell.dateKey}
                title={`${cell.dateKey}: ${cell.reviews} reviews, ${cell.focusMinutes}m focus`}
                className={cn('w-[5px] h-[5px] rounded-[1px]', `soren-heat-${cell.level}`)}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs text-[var(--text-muted)] block">Due next 7 days</span>
          <div className="flex items-end gap-1 h-12 pt-1">
            {dueNext7Days.map((count, idx) => {
              const max = Math.max(1, ...dueNext7Days);
              const pct = Math.max(8, Math.round((count / max) * 100));
              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-0.5 h-full justify-end" title={`+${idx}d: ${count} due`}>
                  <div className="w-full rounded-t-[2px] bg-[var(--accent)] opacity-80" style={{ height: `${pct}%` }} />
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
