import React from 'react';
import { BookOpen, Layers } from 'lucide-react';
import type { WindowProps } from '@/contract';
import { EmptyState, ErrorState, Segmented, Skeleton } from '@/ui/primitives';
import { FlashcardsLibraryPane } from './FlashcardsLibraryPane';
import { FlashcardsReviewStage } from './FlashcardsReviewStage';
import { useFlashcardsStore, type FlashcardsViewMode } from './flashcardsStore';

export function FlashcardsWindow({ mode }: WindowProps): React.ReactElement {
  const loadState = useFlashcardsStore((s) => s.loadState);
  const loadError = useFlashcardsStore((s) => s.loadError);
  const viewMode = useFlashcardsStore((s) => s.viewMode);
  const cards = useFlashcardsStore((s) => s.cards);
  const load = useFlashcardsStore((s) => s.load);
  const setViewMode = useFlashcardsStore((s) => s.setViewMode);
  const createNode = useFlashcardsStore((s) => s.createNode);
  const createCard = useFlashcardsStore((s) => s.createCard);

  React.useEffect(() => {
    if (loadState === 'idle') void load();
  }, [loadState, load]);

  if (loadState === 'loading' || loadState === 'idle') {
    return (
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-7 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-60 md:col-span-2" />
          <Skeleton className="h-60" />
        </div>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <ErrorState
        title="Could not load Flashcards"
        message="Your study decks encountered a storage error."
        details={loadError ?? undefined}
        onRetry={() => void load(true)}
      />
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0 bg-[var(--surface)]" data-testid="flashcards-window">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[var(--accent)]" />
          <span className="font-serif-display text-sm font-semibold text-[var(--heading)]">Flashcards</span>
        </div>
        <Segmented<FlashcardsViewMode>
          ariaLabel="Flashcards view"
          value={viewMode}
          onValueChange={setViewMode}
          options={[
            { value: 'study', label: 'Study' },
            { value: 'library', label: 'Library' },
          ]}
        />
      </div>

      {cards.length === 0 && viewMode === 'study' ? (
        <EmptyState
          title="No decks in queue"
          description="Create a starter topic or switch to Library to import CSV flashcards."
          illustration={<BookOpen className="w-10 h-10 stroke-[1.4]" />}
          actionLabel="Create Starter Card"
          onAction={() => {
            const topic = createNode('topic', 'Starter Deck', null);
            if (topic) {
              createCard({
                topicId: topic.id,
                front: 'What is active recall?',
                back: 'Testing memory directly before checking notes.',
                tags: ['study'],
              });
            }
          }}
        />
      ) : viewMode === 'study' ? (
        <FlashcardsReviewStage compact={mode === 'compact'} />
      ) : (
        <FlashcardsLibraryPane />
      )}
    </div>
  );
}
