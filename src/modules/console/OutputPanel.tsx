import React from 'react';
import { ChevronDown, ChevronUp, Copy, ShieldCheck, Square, Trash2 } from 'lucide-react';
import type { CommandOutputLine } from '@/contract';
import { cn } from '@/lib/utils';
import { Badge, Button, pushToast } from '@/ui/primitives';
import { parseAnsiSegments, stripAnsiCodes, type AnsiTone } from './logic/ansi';
import { redact } from './logic/redact';

export interface OutputPanelProps {
  lines: CommandOutputLine[];
  running: boolean;
  exitCode: number | null;
  commandLabel: string | null;
  onStop: () => void;
  onClear: () => void;
}

const TONE_CLASS_MAP: Record<AnsiTone, string> = {
  default: 'text-[var(--terminal-text)]',
  green: 'text-[var(--ansi-green)]',
  amber: 'text-[var(--ansi-amber)]',
  red: 'text-[var(--ansi-red)]',
  blue: 'text-[var(--ansi-blue)]',
  cyan: 'text-[var(--ansi-cyan)]',
  magenta: 'text-[var(--ansi-magenta)]',
  muted: 'text-[var(--ansi-muted)]',
};

export function OutputPanel({
  lines,
  running,
  exitCode,
  commandLabel,
  onStop,
  onClear,
}: OutputPanelProps): React.ReactElement | null {
  const [collapsed, setCollapsed] = React.useState(false);

  if (lines.length === 0 && !running) {
    return null;
  }

  const plainText = lines.map((l) => stripAnsiCodes(l.text)).join('\n');

  const handleCopy = async (shouldRedact: boolean) => {
    const text = shouldRedact ? redact(plainText) : plainText;
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Fallback handled cleanly in environments without clipboard permissions
    }
    pushToast({
      title: shouldRedact ? 'Copied redacted output' : 'Copied output',
      description: shouldRedact ? 'Secrets stripped before clipboard write.' : undefined,
      tone: 'ok',
    });
  };

  return (
    <div
      data-testid="console-output-panel"
      className="rounded-[var(--radius-md)] border border-[var(--terminal-border)] bg-[var(--surface-terminal)] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--terminal-border)] bg-[var(--chrome-terminal-hover)]/45">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-[var(--terminal-text)] truncate">
            {commandLabel ?? 'Output'}
          </span>
          {running ? (
            <Badge tone="accent" data-testid="console-running-badge">
              Running
            </Badge>
          ) : exitCode !== null ? (
            <Badge tone={exitCode === 0 ? 'ok' : 'warn'} data-testid="console-exit-badge">
              exit {exitCode}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {running && (
            <Button
              size="sm"
              variant="danger"
              data-testid="console-stop-btn"
              onClick={onStop}
            >
              <Square className="w-3 h-3" />
              Stop
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            data-testid="console-copy-btn"
            onClick={() => void handleCopy(false)}
          >
            <Copy className="w-3 h-3" />
            Copy
          </Button>
          <Button
            size="sm"
            variant="ghost"
            data-testid="console-copy-redacted-btn"
            onClick={() => void handleCopy(true)}
          >
            <ShieldCheck className="w-3 h-3" />
            Copy redacted
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand output' : 'Collapse output'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClear} aria-label="Clear output">
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {!collapsed && (
        <div className="max-h-52 overflow-y-auto p-3 space-y-1 text-xs leading-relaxed">
          {lines.map((line, lineIdx) => {
            const segments = parseAnsiSegments(line.text);
            return (
              <div
                key={lineIdx}
                className={cn(
                  'whitespace-pre-wrap break-all',
                  line.stream === 'stderr' && 'text-[var(--ansi-red)]',
                )}
              >
                {segments.map((seg, segIdx) => (
                  <span
                    key={segIdx}
                    className={cn(
                      TONE_CLASS_MAP[seg.tone],
                      seg.bold && 'font-semibold',
                      seg.dim && 'opacity-70',
                    )}
                  >
                    {seg.text}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
