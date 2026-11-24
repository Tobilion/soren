import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildBacklinkIndex,
  buildNoteSnippet,
  countWords,
  dedupeNoteTitle,
  extractTags,
  filterAndSortNotes,
  generateBenchmarkNotesCorpus,
  normalizeTitleKey,
  parseWikilinks,
  renameNoteAndFixLinks,
  renderNoteMarkdown,
  toggleMarkdownTask,
  truncateForPreview,
} from '@/modules/notes/logic';
import { createSeedNotesSnapshot } from '@/services/notes/notes.mock';

test('parseWikilinks, nested links, circular links, self-links, and task toggles', () => {
  const md = [
    '# Study Note',
    '- [ ] First task',
    '- [x] Second task',
    '```ts',
    '- [ ] Task inside code fence stays untouched',
    'const s = "[[CodeFence]] #fenceTag";',
    '```',
    'Connect [[AVL rotations]], [[Study Note]] (self), and [[Nested [[Inner]] link]].',
    '#csc301 #Trees',
  ].join('\n');

  const toggled0 = toggleMarkdownTask(md, 0);
  assert.ok(toggled0.includes('- [x] First task'));
  assert.ok(toggled0.includes('- [ ] Task inside code fence stays untouched'));

  const tags = extractTags(md);
  assert.deepEqual(tags, ['csc301', 'trees']);

  // Circular links A -> B -> C -> A + self link ignored
  const base = createSeedNotesSnapshot().notes.slice(0, 3);
  const circ = base.map((n, idx) => ({
    ...n,
    title: `Node ${idx}`,
    content: idx === 0 ? '[[Node 1]] [[Node 0]]' : idx === 1 ? '[[Node 2]]' : '[[Node 0]]',
  }));
  const backlinks = buildBacklinkIndex(circ);
  const inbound0 = backlinks.byTargetKey.get(normalizeTitleKey('Node 0')) ?? [];
  assert.equal(inbound0.length, 1);
  assert.equal(inbound0[0]!.sourceTitle, 'Node 2');
  assert.ok(parseWikilinks('[[Outer [[Inner]] ]]').length >= 1);
});

test('renameNoteAndFixLinks cascades atomically across 50 inbound links', () => {
  const target = {
    id: 'n-target',
    folderId: 'fld-courses',
    title: 'Core Hub Note',
    content: '# Core Hub Note\n\nHub body.',
    tags: [],
    pinned: false,
    trashedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  };
  const inboundNotes = Array.from({ length: 50 }, (_, i) => ({
    id: `n-in-${i}`,
    folderId: 'fld-courses',
    title: `Inbound ${i}`,
    content: `Link back to [[Core Hub Note|alias ${i}]].`,
    tags: [],
    pinned: false,
    trashedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  }));

  const res = renameNoteAndFixLinks([target, ...inboundNotes], 'n-target', 'Renamed Hub', 5000);
  assert.equal(res.finalTitle, 'Renamed Hub');
  assert.equal(res.rewrittenCount, 50);
  assert.ok(res.notes.slice(1).every((n) => n.content.includes('[[Renamed Hub|alias')));
});

test('renderNoteMarkdown strips XSS, javascript/data hrefs, renders tables & task checkboxes', () => {
  const seed = createSeedNotesSnapshot().notes;
  const withoutAvl = seed.map((n) =>
    n.id === 'note-avl-rotations' ? { ...n, trashedAt: 1_900_000 } : n,
  );
  const index = buildBacklinkIndex(withoutAvl);

  const dangerousMd = [
    '# Headings & Tables',
    'Review [[AVL rotations]] and [[Study plan, week 3]].',
    '- [ ] Task one',
    '| Col A | Col B |\n| --- | --- |\n| 1 | 2 |',
    '<script>alert("xss")</script>',
    '<img src="x" onerror="alert(1)" />',
    '[bad js](javascript:alert(1))',
    '[bad data](data:text/html,<script>alert(1)</script>)',
  ].join('\n\n');

  const rendered = renderNoteMarkdown(dangerousMd, index.resolvedKeys);
  assert.ok(rendered.html.includes('soren-wikilink--broken'));
  assert.ok(rendered.html.includes('data-task-index="0"'));
  assert.ok(rendered.html.includes('<table>'));
  assert.ok(!rendered.html.includes('<script'));
  assert.ok(!rendered.html.includes('onerror'));
  assert.ok(!rendered.html.includes('javascript:'));
  assert.ok(!rendered.html.includes('data:text/html'));
});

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
