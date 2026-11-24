import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { SearchProvider } from '@/contract';
import { eventBus } from '@/core/eventBus';
import type { LinkableEntityItem } from '@/core/study/linkableEntities';
import type { FlashcardItem, FlashcardNode } from '@/services/flashcards/flashcards.types';
import { getBreadcrumbPath } from './tree';

export function sanitizeFlashcardHtml(html: string): string {
  let clean = html;
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    clean = DOMPurify.sanitize(clean, {
      ALLOWED_TAGS: [
        'h1',
        'h2',
        'h3',
        'h4',
        'p',
        'br',
        'hr',
        'ul',
        'ol',
        'li',
        'blockquote',
        'pre',
        'code',
        'strong',
        'em',
        'del',
        'a',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
      ],
      ALLOWED_ATTR: ['href', 'title'],
      ALLOW_DATA_ATTR: false,
    });
  }

  return clean
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|math|form|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      '',
    )
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|math|form|link|meta|img|video|audio|source)[^>]*\/?\s*>/gi,
      '',
    )
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(["'])\s*(?:javascript|vbscript|data):[^"']*\1/gi, 'href="#blocked"');
}

export function renderFlashcardMarkdown(markdown: string): string {
  const clipped = markdown.slice(0, 6_000);
  const rawHtml = marked.parse(clipped, { gfm: true, breaks: true }) as string;
  return sanitizeFlashcardHtml(rawHtml);
}

export function createLiveFlashcardsSearchProvider(
  getNodes: () => FlashcardNode[],
  getCards: () => FlashcardItem[],
  onSelectCard: (topicId: string, cardId: string) => void,
): SearchProvider {
  return {
    id: 'flashcards-live',
    group: 'card',
    async *index() {
      const nodes = getNodes();
      const cards = getCards();
      const nodeById = new Map(nodes.map((n) => [n.id, n]));
      for (const card of cards.slice(0, 1500)) {
        const topic = nodeById.get(card.topicId);
        const pathLabel = getBreadcrumbPath(nodes, card.topicId)
          .map((n) => n.name)
          .join(' / ');
        yield {
          id: `live-flashcard-${card.id}`,
          group: 'card',
          title: card.front.replace(/[`*_#]/g, '').slice(0, 72) || 'Flashcard',
          subtitle: `${pathLabel || topic?.name || 'Deck'}${card.tags.length > 0 ? ` · #${card.tags.join(' #')}` : ''}`,
          keywords: [card.front.toLowerCase(), ...card.tags, pathLabel.toLowerCase()],
          body: card.back.replace(/[`*_#]/g, '').slice(0, 160),
          icon: 'flashcards',
          onOpen: () => {
            onSelectCard(card.topicId, card.id);
            eventBus.emit('window.open', { appId: 'flashcards' });
          },
        };
      }
    },
  };
}

export function buildLinkableFlashcardEntities(nodes: FlashcardNode[]): LinkableEntityItem[] {
  const out: LinkableEntityItem[] = [];
  for (const node of nodes) {
    if (node.kind === 'course' || node.kind === 'topic') {
      const parentPath = getBreadcrumbPath(nodes, node.id)
        .slice(0, -1)
        .map((n) => n.name)
        .join(' / ');
      out.push({
        type: node.kind,
        id: node.id,
        label: node.name,
        subtitle: parentPath || (node.kind === 'course' ? 'Course' : 'Topic'),
      });
    }
  }
  return out;
}
