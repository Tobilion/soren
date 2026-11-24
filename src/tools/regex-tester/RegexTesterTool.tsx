import React from 'react';
import { BookmarkPlus, History } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { Badge, Button, Input } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import {
  formatRegexHistoryInput,
  parseRegexHistoryInput,
  runRegexWithTimeout,
  type RegexMatchItem,
  type RegexRunResult,
} from './logic';

const AVAILABLE_FLAGS = ['g', 'i', 'm', 's', 'u'] as const;

export function RegexTesterTool(_props: ToolProps): React.ReactElement {
  const [pattern, setPattern] = React.useState('(\\w+)=(\\d+)');
  const [flags, setFlags] = React.useState<string[]>(['g']);
  const [sample, setSample] = React.useState('port=3000 timeout=250 phase=4');
  const [result, setResult] = React.useState<RegexRunResult>({ ok: true, matches: [] });
  const [showHist, setShowHist] = React.useState(false);
  const { items, record, clear } = useToolHistory('regex-tester');

  React.useEffect(() => {
    let active = true;
    void runRegexWithTimeout(pattern, flags.join(''), sample, 250).then((res) => {
      if (active) setResult(res);
    });
    return () => {
      active = false;
    };
  }, [pattern, flags, sample]);

  const toggleFlag = (f: string) =>
    setFlags((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));

  const savePatternToHistory = () => {
    if (!pattern.trim() || !result.ok) return;
    void record(
      formatRegexHistoryInput(pattern, flags),
      `${result.matches.length} ${result.matches.length === 1 ? 'match' : 'matches'}`,
    );
  };

  const renderHighlighted = (text: string, matches: RegexMatchItem[]): React.ReactNode => {
    if (matches.length === 0) return text;
    const chunks: React.ReactNode[] = [];
    let cursor = 0;
    matches.forEach((m, i) => {
      if (m.index > cursor) chunks.push(text.slice(cursor, m.index));
      chunks.push(
        <mark key={i} className="rounded-[2px] bg-[var(--accent-soft)] text-[var(--accent)] px-0.5 font-semibold">
          {m.match || '∅'}
        </mark>,
      );
      cursor = Math.max(cursor, m.index + m.match.length);
    });
    if (cursor < text.length) chunks.push(text.slice(cursor));
    return chunks;
  };

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 overflow-y-auto bg-[var(--surface)]" data-testid="tool-regex-tester">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[160px]">
          <Input
            aria-label="Regular expression pattern"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                savePatternToHistory();
              }
            }}
            placeholder="Pattern..."
            className="font-mono-code text-xs"
          />
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Regex flags">
          {AVAILABLE_FLAGS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => toggleFlag(f)}
              aria-pressed={flags.includes(f)}
              className={`h-8 w-8 rounded-[var(--radius-sm)] border text-xs font-mono-code cursor-pointer ${
                flags.includes(f)
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <Badge tone={result.ok ? 'ok' : 'danger'} data-testid="regex-status-badge">
          {result.ok ? `${result.matches.length} matches` : result.timedOut ? 'Timeout' : 'Error'}
        </Badge>
        <Button
          size="sm"
          variant="secondary"
          disabled={!pattern.trim() || !result.ok}
          onClick={savePatternToHistory}
          aria-label="Save regex to history"
        >
          <BookmarkPlus className="w-3.5 h-3.5 mr-1" /> Save
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setShowHist((v) => !v)}
          aria-label="Toggle regex history"
          aria-expanded={showHist}
        >
          <History className="w-3.5 h-3.5 mr-1" /> {items.length}
        </Button>
      </div>

      {showHist ? (
        <div className="flex-1 min-h-[140px] rounded-[var(--radius-md)] border border-[var(--border)] p-2.5 space-y-1.5 overflow-y-auto" data-testid="regex-history-panel">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Last 20 patterns</span>
            <Button size="sm" variant="ghost" onClick={() => void clear()}>Clear</Button>
          </div>
          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Press Enter or Save to store a pattern in history.</p>
          ) : (
            items.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  const parsed = parseRegexHistoryInput(h.input);
                  setPattern(parsed.pattern);
                  setFlags(parsed.flags);
                  setShowHist(false);
                }}
                className="w-full text-left text-xs font-mono-code p-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--surface-2)] cursor-pointer flex justify-between gap-2"
              >
                <span className="truncate text-[var(--heading)]">{h.input}</span>
                <span className="shrink-0 text-[var(--text-muted)]">{h.output}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        <>
          {!result.ok && (
            <div className="text-xs text-[var(--danger)] rounded-[var(--radius-sm)] border border-[var(--danger)] px-2.5 py-1.5">
              {result.error}
            </div>
          )}

          <textarea
            aria-label="Test string"
            rows={3}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code text-[var(--text)]"
          />

          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code whitespace-pre-wrap">
            {renderHighlighted(sample, result.matches)}
          </div>

          {result.matches.length > 0 && (
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {result.matches.map((m, idx) => (
                <div key={idx} className="text-xs font-mono-code rounded-[var(--radius-sm)] border border-[var(--border)] px-2 py-1 flex flex-wrap gap-2">
                  <span className="text-[var(--text-muted)]">#{idx + 1} @{m.index}:</span>
                  <span className="text-[var(--heading)] font-medium">{JSON.stringify(m.match)}</span>
                  {m.groups.length > 0 && (
                    <span className="text-[var(--accent)]">groups: [{m.groups.map((g) => JSON.stringify(g)).join(', ')}]</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
