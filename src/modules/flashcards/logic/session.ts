import type { FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { DEFAULT_LEECH_THRESHOLD, isCardLeech } from '@/engines/studyflash/sm2';
import { getDescendantTopicIds } from './tree';

export interface StudySessionOptions {
  scopeNodeId: string | null;
  cramMode: boolean;
  leechesOnly: boolean;
  limit: number;
  leechThreshold?: number;
  nowMs: number;
}

export function buildStudySessionQueue(
  nodes: FlashcardNode[],
  cards: FlashcardItem[],
  opts: StudySessionOptions,
): FlashcardItem[] {
  const topicIds = opts.scopeNodeId === null ? null : getDescendantTopicIds(nodes, opts.scopeNodeId);
  const threshold = opts.leechThreshold ?? DEFAULT_LEECH_THRESHOLD;
  const cap = Math.max(1, opts.limit || 40);

  const selected: FlashcardItem[] = [];
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i]!;
    if (topicIds && !topicIds.has(card.topicId)) continue;
    if (opts.leechesOnly && !isCardLeech(card, threshold)) continue;
    if (!opts.cramMode) {
      if (card.suspended) continue;
      if (card.dueAt > opts.nowMs) continue;
    }
    selected.push(card);
    if (selected.length >= cap && !opts.cramMode) {
      // Allow partial cap stop early once we have enough due items in default scan order
      if (selected.length >= cap * 2) break;
    }
  }

  selected.sort((a, b) => a.dueAt - b.dueAt);
  return selected.slice(0, cap);
}

export function sanitizeImageDataUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}
