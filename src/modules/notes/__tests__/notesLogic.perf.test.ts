// Perf-only suite: 5,000-note search, 200k preview and 1 MB paste (Phase 6e, item 7).
// Budget and assertions are unchanged from the original functional suite.

import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildNoteSnippet,
  countWords,
  dedupeNoteTitle,
  filterAndSortNotes,
  generateBenchmarkNotesCorpus,
  renderNoteMarkdown,
  truncateForPreview,
} from '@/modules/notes/logic';

test('Notes stress: 5,000 notes search < 50ms, 200k-char preview & 1MB paste stay fast', () => {
  const corpus = generateBenchmarkNotesCorpus(5_000);
  const queries = ['avl', 'csc 301', 'oja', 'lagos', 'sqlite'];
  const measured: Array<{ q: string; ms: number; hits: number }> = [];

  for (const q of queries) {
    const res = filterAndSortNotes(corpus, {
      folderFilter: 'all',
      folders: [],
      activeTag: null,
      query: q,
      sortBy: 'updated',
    });
    assert.ok(res.elapsedMs < 50, `5k search for "${q}" took ${res.elapsedMs}ms (>= 50ms)`);
    measured.push({ q, ms: res.elapsedMs, hits: res.items.length });
  }
  console.log('[NotesSearch-5000]', JSON.stringify(measured));

  // 200k-character note benchmark
  const note200k = '# Huge Note\n\n' + 'token word '.repeat(20_000);
  const t0 = performance.now();
  const rendered200k = renderNoteMarkdown(note200k, new Set());
  const words = countWords(note200k);
  const snippet = buildNoteSnippet(note200k);
  const elapsed200k = Number((performance.now() - t0).toFixed(2));
  assert.equal(rendered200k.truncated, true);
  assert.ok(words > 30_000);
  assert.ok(snippet.length <= 84);
  assert.ok(elapsed200k < 100, `200k-char processing took ${elapsed200k}ms`);

  // 1 MB string + HTML script payload
  const oneMbWithXss =
    '<img src=x onerror=alert(9)><script>steal()</script>\n' + 'alpha beta '.repeat(95_000);
  const t1 = performance.now();
  const sliced1Mb = truncateForPreview(oneMbWithXss);
  const rendered1Mb = renderNoteMarkdown(oneMbWithXss, new Set());
  const elapsed1Mb = Number((performance.now() - t1).toFixed(2));
  assert.equal(sliced1Mb.markdown.length, 12_000);
  assert.ok(!rendered1Mb.html.includes('<script'));
  assert.ok(!rendered1Mb.html.includes('onerror'));
  console.log(
    '[NotesHugePerf]',
    JSON.stringify({ chars200kMs: elapsed200k, oneMbMs: elapsed1Mb, words }),
  );
  assert.equal(dedupeNoteTitle('Unique Title XYZ', corpus), 'Unique Title XYZ');
});
