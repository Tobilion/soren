import type {
  CollectionKind,
  FlashcardItem,
  FlashcardNode,
} from '@/services/flashcards/flashcards.types';
import { isCardMastered } from '@/engines/studyflash/sm2';

export const COLLECTION_KIND_ORDER: Record<CollectionKind, number> = {
  year: 0,
  semester: 1,
  course: 2,
  topic: 3,
};

export const COLLECTION_KIND_LABEL: Record<CollectionKind, string> = {
  year: 'Year',
  semester: 'Semester',
  course: 'Course',
  topic: 'Topic',
};

export function getAllowedParentKinds(kind: CollectionKind): CollectionKind[] {
  const rank = COLLECTION_KIND_ORDER[kind];
  return (Object.keys(COLLECTION_KIND_ORDER) as CollectionKind[]).filter(
    (k) => COLLECTION_KIND_ORDER[k] < rank,
  );
}

export function getChildNodes(nodes: FlashcardNode[], parentId: string | null): FlashcardNode[] {
  return nodes
    .filter((n) => n.parentId === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getBreadcrumbPath(nodes: FlashcardNode[], nodeId: string | null): FlashcardNode[] {
  if (!nodeId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: FlashcardNode[] = [];
  const visited = new Set<string>();
  let curr = byId.get(nodeId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return chain;
}

export function getDescendantNodeIds(nodes: FlashcardNode[], rootId: string): string[] {
  const childrenMap = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId) {
      const list = childrenMap.get(node.parentId) ?? [];
      list.push(node.id);
      childrenMap.set(node.parentId, list);
    }
  }
  const out: string[] = [];
  const stack = [rootId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    for (const childId of childrenMap.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return out;
}

export function getDescendantTopicIds(
  nodes: FlashcardNode[],
  scopeNodeId: string | null,
): Set<string> {
  if (scopeNodeId === null) {
    return new Set(nodes.filter((n) => n.kind === 'topic').map((n) => n.id));
  }
  const target = nodes.find((n) => n.id === scopeNodeId);
  if (!target) return new Set();
  if (target.kind === 'topic') return new Set([target.id]);
  const allDesc = new Set(getDescendantNodeIds(nodes, scopeNodeId));
  return new Set(nodes.filter((n) => allDesc.has(n.id) && n.kind === 'topic').map((n) => n.id));
}

export function canMoveNode(
  nodes: FlashcardNode[],
  nodeId: string,
  newParentId: string | null,
): boolean {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return false;
  if (newParentId === null) return true;
  if (newParentId === nodeId) return false;
  const descendants = new Set(getDescendantNodeIds(nodes, nodeId));
  if (descendants.has(newParentId)) return false;
  const parent = nodes.find((n) => n.id === newParentId);
  if (!parent) return false;
  return COLLECTION_KIND_ORDER[parent.kind] < COLLECTION_KIND_ORDER[node.kind];
}

export function computeDeleteNodePlan(
  nodes: FlashcardNode[],
  cards: FlashcardItem[],
  nodeId: string,
): { removedNodeIds: Set<string>; removedCardCount: number } {
  const removedNodeIds = new Set(getDescendantNodeIds(nodes, nodeId));
  const removedCardCount = cards.filter((c) => removedNodeIds.has(c.topicId)).length;
  return { removedNodeIds, removedCardCount };
}

export interface CourseMasteryRow {
  nodeId: string;
  name: string;
  breadcrumb: string;
  totalCards: number;
  masteredCards: number;
  percent: number;
}

export function computeCourseMasteryBars(
  nodes: FlashcardNode[],
  cards: FlashcardItem[],
): CourseMasteryRow[] {
  const courses = nodes.filter((n) => n.kind === 'course');
  return courses.map((course) => {
    const topicIds = getDescendantTopicIds(nodes, course.id);
    const courseCards = cards.filter((c) => topicIds.has(c.topicId));
    const masteredCards = courseCards.filter((c) => isCardMastered(c)).length;
    const totalCards = courseCards.length;
    const path = getBreadcrumbPath(nodes, course.id)
      .slice(0, -1)
      .map((p) => p.name)
      .join(' / ');
    return {
      nodeId: course.id,
      name: course.name,
      breadcrumb: path,
      totalCards,
      masteredCards,
      percent: totalCards === 0 ? 0 : Math.round((masteredCards / totalCards) * 100),
    };
  });
}
