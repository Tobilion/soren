import React from 'react';
import { Copy } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { Badge, Button, pushToast } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import { validateAndFormatJson } from './logic';

function JsonTreeNode({ label, value }: { label: string; value: unknown }): React.ReactElement {
  const [open, setOpen] = React.useState(true);
  if (value !== null && typeof value === 'object') {
    const entries = Array.isArray(value)
      ? value.map((v, i) => [String(i), v] as const)
      : Object.entries(value as Record<string, unknown>);
    return (
      <div className="pl-3 border-l border-[var(--border)]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="text-xs font-mono-code text-[var(--heading)] hover:text-[var(--accent)] cursor-pointer"
        >
          {open ? '▼' : '▶'} {label} ({entries.length})
        </button>
        {open && entries.map(([k, v]) => <JsonTreeNode key={k} label={k} value={v} />)}
      </div>
    );
  }
  return (
    <div className="pl-3 text-xs font-mono-code text-[var(--text-muted)]">
      <span className="text-[var(--text)]">{label}:</span> {JSON.stringify(value)}
    </div>
  );
}

export function JsonTool(_props: ToolProps): React.ReactElement {
  const [raw, setRaw] = React.useState('{\n  "app": "Soren",\n  "phase": 4,\n  "tools": ["json", "calc"]\n}');
  const { record } = useToolHistory('json-tool');
  const check = React.useMemo(() => validateAndFormatJson(raw), [raw]);

  return (
    <div className="h-full flex flex-col gap-2.5 p-3.5 overflow-hidden bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="primary"
            disabled={!check.valid}
            onClick={() => {
              if (check.formatted) {
                setRaw(check.formatted);
                void record(raw.slice(0, 60), 'Formatted');
              }
            }}
          >
            Format
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!check.valid}
            onClick={() => {
              if (check.minified) {
                setRaw(check.minified);
                void record(raw.slice(0, 60), 'Minified');
              }
            }}
          >
            Minify
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard?.writeText(raw);
              pushToast({ title: 'Copied JSON', tone: 'ok' });
            }}
          >
            <Copy className="w-3.5 h-3.5 mr-1" /> Copy
          </Button>
        </div>
        {check.valid ? (
          <Badge tone="ok">Valid JSON</Badge>
        ) : (
          <Badge tone="danger" data-testid="json-error-badge">
            Line {check.line}, Col {check.column}
          </Badge>
        )}
      </div>

      {!check.valid && (
        <div className="text-xs text-[var(--danger)] rounded-[var(--radius-sm)] border border-[var(--danger)] px-2.5 py-1.5">
          {check.error}
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-2.5 overflow-hidden">
        <textarea
          aria-label="JSON source"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          className="h-full min-h-[160px] resize-none rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code text-[var(--text)]"
        />
        <div className="h-full min-h-[160px] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
          {check.valid ? (
            <JsonTreeNode label="root" value={check.parsed} />
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Fix syntax error to inspect tree view.</span>
          )}
        </div>
      </div>
    </div>
  );
}
