import type { SearchDoc, SearchGroup, SearchProvider } from '@/contract';

export interface SearchHit {
  doc: SearchDoc;
  score: number;
  titleMatches: number[];
}

export interface SearchQueryResult {
  hits: SearchHit[];
  elapsedMs: number;
  totalDocs: number;
  failedProviders: Array<{ id: string; group: SearchGroup; message: string }>;
}

const GROUP_ORDER: SearchGroup[] = ['app', 'scene', 'command', 'note', 'card', 'reminder', 'tool'];

export function fuzzyMatchScore(
  query: string,
  text: string,
): { score: number; indices: number[] } | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 1, indices: [] };

  const target = text.toLowerCase();
  const exactPos = target.indexOf(q);
  if (exactPos !== -1) {
    const indices = Array.from({ length: q.length }, (_, idx) => exactPos + idx);
    const startBonus = exactPos === 0 ? 120 : 60 - Math.min(40, exactPos);
    return { score: 200 + startBonus - (target.length - q.length) * 0.25, indices };
  }

  let qi = 0;
  let score = 0;
  let consecutive = 0;
  const indices: number[] = [];

  for (let ti = 0; ti < target.length && qi < q.length; ti++) {
    if (target.charAt(ti) === q.charAt(qi)) {
      indices.push(ti);
      consecutive += 1;
      score += 12 + consecutive * 8;
      if (ti === 0 || target.charAt(ti - 1) === ' ' || target.charAt(ti - 1) === '-') {
        score += 14;
      }
      qi += 1;
    } else {
      consecutive = 0;
    }
  }

  if (qi < q.length) return null;
  return { score: score - target.length * 0.1, indices };
}

export class SearchIndex {
  private providers = new Map<string, SearchProvider>();
  private docs: SearchDoc[] = [];
  private failedProviders: Array<{ id: string; group: SearchGroup; message: string }> = [];
  private indexed = false;
  public lastSearchMs = 0;
  public lastTotalDocs = 0;

  registerProvider(provider: SearchProvider): void {
    this.providers.set(provider.id, provider);
    this.indexed = false;
  }

  unregisterProvider(id: string): void {
    this.providers.delete(id);
    this.indexed = false;
  }

  clearProviders(): void {
    this.providers.clear();
    this.docs = [];
    this.failedProviders = [];
    this.indexed = false;
  }

  getProviders(): SearchProvider[] {
    return Array.from(this.providers.values());
  }

  async rebuild(): Promise<void> {
    const collected: SearchDoc[] = [];
    const failed: Array<{ id: string; group: SearchGroup; message: string }> = [];

    for (const provider of this.providers.values()) {
      try {
        for await (const doc of provider.index()) {
          collected.push(doc);
        }
      } catch (error) {
        failed.push({
          id: provider.id,
          group: provider.group,
          message: error instanceof Error ? error.message : 'Unknown index failure',
        });
      }
    }

    this.docs = collected;
    this.failedProviders = failed;
    this.indexed = true;
    this.lastTotalDocs = collected.length;
  }

  getDocCount(): number {
    return this.docs.length;
  }

  getFailedProviders(): Array<{ id: string; group: SearchGroup; message: string }> {
    return this.failedProviders;
  }

  async query(
    rawQuery: string,
    options?: {
      groups?: SearchGroup[];
      limitPerGroup?: number;
      artificialDelayMs?: number;
    },
  ): Promise<SearchQueryResult> {
    if (!this.indexed) {
      await this.rebuild();
    }

    if (options?.artificialDelayMs && options.artificialDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, options.artificialDelayMs));
    }

    const t0 = performance.now();
    const q = rawQuery.trim();
    const allowedGroups = options?.groups ? new Set(options.groups) : null;
    const limitPerGroup = options?.limitPerGroup ?? 5;

    const buckets = new Map<SearchGroup, SearchHit[]>();
    for (const group of GROUP_ORDER) {
      buckets.set(group, []);
    }

    for (const doc of this.docs) {
      if (allowedGroups && !allowedGroups.has(doc.group)) continue;

      const titleMatch = fuzzyMatchScore(q, doc.title);
      let bestScore = titleMatch ? titleMatch.score + 40 : -Infinity;
      const titleMatches = titleMatch?.indices ?? [];

      if (doc.subtitle) {
        const sub = fuzzyMatchScore(q, doc.subtitle);
        if (sub && sub.score > bestScore) bestScore = sub.score;
      }

      if (doc.keywords && doc.keywords.length > 0) {
        for (const kw of doc.keywords) {
          const km = fuzzyMatchScore(q, kw);
          if (km && km.score + 10 > bestScore) bestScore = km.score + 10;
        }
      }

      if (q.length >= 2 && doc.body) {
        const bm = fuzzyMatchScore(q, doc.body.slice(0, 120));
        if (bm && bm.score - 20 > bestScore) bestScore = bm.score - 20;
      }

      if (bestScore > -Infinity) {
        buckets.get(doc.group)?.push({ doc, score: bestScore, titleMatches });
      }
    }

    const hits: SearchHit[] = [];
    for (const group of GROUP_ORDER) {
      const groupHits = buckets.get(group) ?? [];
      groupHits.sort((a, b) => b.score - a.score);
      hits.push(...groupHits.slice(0, limitPerGroup));
    }

    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    this.lastSearchMs = elapsedMs;
    this.lastTotalDocs = this.docs.length;

    return {
      hits,
      elapsedMs,
      totalDocs: this.docs.length,
      failedProviders: this.failedProviders,
    };
  }
}

export const searchIndex = new SearchIndex();
