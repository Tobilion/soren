import type { NoteFolder, NoteItem } from '@/services/notes/notes.types';

export interface ParsedWikilink {
  raw: string;
  target: string;
  alias?: string;
  key: string;
  start: number;
  end: number;
}

export interface BacklinkEntry {
  sourceId: string;
  sourceTitle: string;
  excerpt: string;
}

export interface BacklinkIndex {
  byTargetKey: Map<string, BacklinkEntry[]>;
  resolvedKeys: Set<string>;
}

export function normalizeTitleKey(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Splits markdown into prose vs code spans/fences so parsers never rewrite
 * or extract syntax tokens inside ```fences``` or `inline code`.
 */
export function splitMarkdownCodeSegments(
  markdown: string,
): Array<{ text: string; isCode: boolean; offset: number }> {
  const segments: Array<{ text: string; isCode: boolean; offset: number }> = [];
  const pattern = /```[\s\S]*?```|`[^`\n]+`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(markdown)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: markdown.slice(lastIndex, match.index),
        isCode: false,
        offset: lastIndex,
      });
    }
    segments.push({
      text: match[0],
      isCode: true,
      offset: match.index,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < markdown.length) {
    segments.push({
      text: markdown.slice(lastIndex),
      isCode: false,
      offset: lastIndex,
    });
  }

  return segments;
}

export function parseWikilinks(markdown: string): ParsedWikilink[] {
  const results: ParsedWikilink[] = [];
  const segments = splitMarkdownCodeSegments(markdown);
  const linkPattern = /\[\[([^[\]\n]+?)\]\]/g;

  for (const seg of segments) {
    if (seg.isCode) continue;
    let m: RegExpExecArray | null;
    linkPattern.lastIndex = 0;
    while ((m = linkPattern.exec(seg.text)) !== null) {
      const inner = m[1] ?? '';
      const pipeIdx = inner.indexOf('|');
      const target = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const alias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : undefined;
      if (!target) continue;
      results.push({
        raw: m[0],
        target,
        alias: alias || undefined,
        key: normalizeTitleKey(target),
        start: seg.offset + m.index,
        end: seg.offset + m.index + m[0].length,
      });
    }
  }

  return results;
}

export function extractTags(markdown: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const segments = splitMarkdownCodeSegments(markdown.slice(0, 24_000));
  const tagPattern = /(^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]{0,39})\b/g;

  for (const seg of segments) {
    if (seg.isCode) continue;
    let m: RegExpExecArray | null;
    tagPattern.lastIndex = 0;
    while ((m = tagPattern.exec(seg.text)) !== null) {
      const tag = (m[2] ?? '').toLowerCase();
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        ordered.push(tag);
      }
    }
  }

  return ordered;
}

export function dedupeNoteTitle(
  desiredTitle: string,
  notes: Array<Pick<NoteItem, 'id' | 'title' | 'trashedAt'>>,
  selfId?: string,
): string {
  const clean = desiredTitle.trim() || 'Untitled note';
  const taken = new Set(
    notes
      .filter((n) => n.trashedAt === null && n.id !== selfId)
      .map((n) => normalizeTitleKey(n.title)),
  );

  if (!taken.has(normalizeTitleKey(clean))) {
    return clean;
  }

  const base = clean.replace(/\s+\(\d+\)$/, '').trim() || clean;
  let counter = 2;
  while (taken.has(normalizeTitleKey(`${base} (${counter})`))) {
    counter += 1;
  }
  return `${base} (${counter})`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Atomically renames a note (deduping duplicate titles) and rewrites all
 * `[[oldTitle]]` and `[[oldTitle|alias]]` wikilinks outside code blocks.
 */
export function renameNoteAndFixLinks(
  notes: NoteItem[],
  noteId: string,
  desiredTitle: string,
  nowMs: number,
): { notes: NoteItem[]; finalTitle: string; rewrittenCount: number } {
  const target = notes.find((n) => n.id === noteId);
  if (!target) {
    return { notes, finalTitle: desiredTitle.trim() || 'Untitled note', rewrittenCount: 0 };
  }

  const oldTitle = target.title;
  const oldKey = normalizeTitleKey(oldTitle);
  const finalTitle = dedupeNoteTitle(desiredTitle, notes, noteId);

  if (oldTitle === finalTitle) {
    return { notes, finalTitle, rewrittenCount: 0 };
  }

  let rewrittenCount = 0;
  const linkPattern = /\[\[([^[\]\n]+?)\]\]/g;
  const h1Pattern = new RegExp(`^#\\s+${escapeRegExp(oldTitle)}\\s*$`, 'm');

  const updatedNotes = notes.map((note) => {
    let nextContent = note.content;

    if (note.id === noteId && h1Pattern.test(nextContent)) {
      nextContent = nextContent.replace(h1Pattern, `# ${finalTitle}`);
    }

    const segments = splitMarkdownCodeSegments(nextContent);
    let noteChanged = nextContent !== note.content;
    const rebuilt = segments
      .map((seg) => {
        if (seg.isCode) return seg.text;
        return seg.text.replace(linkPattern, (full, inner: string) => {
          const pipeIdx = inner.indexOf('|');
          const linkTarget = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
          if (normalizeTitleKey(linkTarget) !== oldKey) return full;
          rewrittenCount += 1;
          noteChanged = true;
          const alias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : '';
          return alias ? `[[${finalTitle}|${alias}]]` : `[[${finalTitle}]]`;
        });
      })
      .join('');

    if (note.id === noteId) {
      return {
        ...note,
        title: finalTitle,
        content: rebuilt,
        updatedAt: nowMs,
      };
    }

    if (noteChanged) {
      return {
        ...note,
        content: rebuilt,
        updatedAt: nowMs,
      };
    }

    return note;
  });

  return { notes: updatedNotes, finalTitle, rewrittenCount };
}

function extractExcerptForLink(content: string, targetKey: string): string {
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const links = parseWikilinks(line);
    if (links.some((l) => l.key === targetKey)) {
      return line.trim().slice(0, 120);
    }
  }
  return '';
}

export function buildBacklinkIndex(notes: NoteItem[]): BacklinkIndex {
  const activeNotes = notes.filter((n) => n.trashedAt === null);
  const resolvedKeys = new Set(activeNotes.map((n) => normalizeTitleKey(n.title)));
  const byTargetKey = new Map<string, BacklinkEntry[]>();

  for (const source of activeNotes) {
    const seenTargetsForSource = new Set<string>();
    const links = parseWikilinks(source.content);

    for (const link of links) {
      if (link.key === normalizeTitleKey(source.title)) continue;
      if (seenTargetsForSource.has(link.key)) continue;
      seenTargetsForSource.add(link.key);

      const list = byTargetKey.get(link.key) ?? [];
      list.push({
        sourceId: source.id,
        sourceTitle: source.title,
        excerpt: extractExcerptForLink(source.content, link.key),
      });
      byTargetKey.set(link.key, list);
    }
  }

  return { byTargetKey, resolvedKeys };
}

export function collectDescendantFolderIds(
  folders: NoteFolder[],
  rootFolderId: string,
): Set<string> {
  const result = new Set<string>([rootFolderId]);
  let added = true;
  while (added) {
    added = false;
    for (const folder of folders) {
      if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) {
        result.add(folder.id);
        added = true;
      }
    }
  }
  return result;
}
