import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { normalizeTitleKey, splitMarkdownCodeSegments } from './wikilinks';

const PREVIEW_CHAR_LIMIT = 12_000;
const WIKILINK_HREF_PREFIX = '#soren-wikilink:';

export interface PreviewSliceResult {
  markdown: string;
  truncated: boolean;
  totalChars: number;
}

export function countWords(markdown: string): number {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`#*[\]()>-]/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function buildNoteSnippet(markdown: string, maxLen = 84): string {
  const lines = markdown
    .slice(0, 2_000)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('# ') && !line.startsWith('```'));
  const plain = lines
    .join(' ')
    .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_m, target: string, alias?: string) =>
      (alias ?? target).trim(),
    )
    .replace(/[*_`~]/g, '')
    .trim();
  if (!plain) return 'Empty note';
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1)}…` : plain;
}

export function toggleMarkdownTask(markdown: string, targetTaskIndex: number): string {
  if (targetTaskIndex < 0) return markdown;
  const segments = splitMarkdownCodeSegments(markdown);
  let taskIdx = 0;
  let toggled = false;
  const taskPattern = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/gm;

  const rebuilt = segments
    .map((seg) => {
      if (seg.isCode || toggled) return seg.text;
      taskPattern.lastIndex = 0;
      return seg.text.replace(taskPattern, (full, prefix: string, mark: string, suffix: string) => {
        const current = taskIdx;
        taskIdx += 1;
        if (current !== targetTaskIndex) return full;
        toggled = true;
        const nextMark = mark === ' ' ? 'x' : ' ';
        return `${prefix}${nextMark}${suffix}`;
      });
    })
    .join('');

  return rebuilt;
}

export function truncateForPreview(
  markdown: string,
  limit = PREVIEW_CHAR_LIMIT,
): PreviewSliceResult {
  if (markdown.length <= limit) {
    return { markdown, truncated: false, totalChars: markdown.length };
  }
  return {
    markdown: markdown.slice(0, limit),
    truncated: true,
    totalChars: markdown.length,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Hardened sanitizer used directly in Node tests and as pre/post guard around DOMPurify.
 */
export function sanitizeMarkdownHtml(html: string): string {
  let clean = html;
  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    clean = DOMPurify.sanitize(clean, {
      ALLOWED_TAGS: [
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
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
        'span',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
        'input',
      ],
      ALLOWED_ATTR: [
        'href',
        'title',
        'class',
        'type',
        'checked',
        'disabled',
        'data-wikilink',
        'data-broken',
      ],
      ALLOW_DATA_ATTR: false,
    });
  }

  // Always strip executable tags/attributes so Node test environment behaves identically to browser DOMPurify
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

function preprocessWikilinksAndTags(markdown: string): string {
  const segments = splitMarkdownCodeSegments(markdown);
  return segments
    .map((seg) => {
      if (seg.isCode) return seg.text;
      return seg.text.replace(/\[\[([^[\]\n]+?)\]\]/g, (_full, inner: string) => {
        const pipeIdx = inner.indexOf('|');
        const target = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
        const alias = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : target).trim();
        if (!target) return '';
        const safeLabel = alias.replace(/[[\]]/g, '');
        return `[${safeLabel}](${WIKILINK_HREF_PREFIX}${encodeURIComponent(target)})`;
      });
    })
    .join('');
}

export function renderNoteMarkdown(
  markdown: string,
  resolvedTitleKeys: Set<string>,
): { html: string; truncated: boolean; totalChars: number } {
  const sliced = truncateForPreview(markdown);
  const prepared = preprocessWikilinksAndTags(sliced.markdown);
  const rawHtml = marked.parse(prepared, { gfm: true, breaks: true }) as string;
  let safeHtml = sanitizeMarkdownHtml(rawHtml);

  // Enhance wikilink anchors (safe fragment links) with resolved vs broken marker classes
  safeHtml = safeHtml.replace(
    /<a\b[^>]*href="#soren-wikilink:([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_full, encodedTarget: string, labelHtml: string) => {
      let decoded: string;
      try {
        decoded = decodeURIComponent(encodedTarget);
      } catch {
        decoded = encodedTarget;
      }
      const isResolved = resolvedTitleKeys.has(normalizeTitleKey(decoded));
      const cls = isResolved ? 'soren-wikilink' : 'soren-wikilink soren-wikilink--broken';
      const safeTarget = escapeHtmlAttr(decoded);
      const brokenAttr = isResolved ? 'false' : 'true';
      const suffix = isResolved
        ? ''
        : ' <span class="soren-wikilink-missing" aria-label="Missing note">(missing)</span>';
      return `<button type="button" class="${cls}" data-wikilink="${safeTarget}" data-broken="${brokenAttr}">${labelHtml}${suffix}</button>`;
    },
  );

  // Turn GFM task-list checkboxes into interactive toggles backed by React click delegation
  let taskIdx = 0;
  safeHtml = safeHtml.replace(/<input\b[^>]*type=["']checkbox["'][^>]*>/gi, (tag) => {
    const isChecked = /\bchecked\b/i.test(tag);
    const idx = taskIdx;
    taskIdx += 1;
    return `<input type="checkbox" class="soren-task-checkbox" data-task-index="${idx}" aria-label="Toggle task item ${idx + 1}"${isChecked ? ' checked' : ''}>`;
  });

  // Render inline #tag tokens inside non-tag prose text cleanly
  safeHtml = safeHtml.replace(
    /(^|[\s(>])#([a-zA-Z][a-zA-Z0-9_-]{0,39})\b(?![^<]*>)/g,
    (_m, lead: string, tag: string) =>
      `${lead}<span class="soren-tag-pill">#${tag.toLowerCase()}</span>`,
  );

  return {
    html: safeHtml,
    truncated: sliced.truncated,
    totalChars: sliced.totalChars,
  };
}
