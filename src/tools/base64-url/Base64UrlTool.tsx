import React from 'react';
import { Copy } from 'lucide-react';
import type { ToolProps } from '@/contract';
import { Button, pushToast, Segmented } from '@/ui/primitives';
import { useToolHistory } from '../shared/useToolHistory';
import {
  decodeUrlComponentSafe,
  decodeUtf8Base64,
  encodeUrlComponentSafe,
  encodeUtf8Base64,
  type CodecMode,
} from './logic';

export function Base64UrlTool(_props: ToolProps): React.ReactElement {
  const [mode, setMode] = React.useState<CodecMode>('base64');
  const [input, setInput] = React.useState('Soren Study Workspace — CAFÉ ☕');
  const [output, setOutput] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const { record } = useToolHistory('base64-url');

  const handleEncode = () => {
    setError(null);
    const res = mode === 'base64' ? encodeUtf8Base64(input) : encodeUrlComponentSafe(input);
    setOutput(res);
    void record(`ENC(${mode}): ${input.slice(0, 32)}`, res.slice(0, 48));
  };

  const handleDecode = () => {
    const res = mode === 'base64' ? decodeUtf8Base64(input) : decodeUrlComponentSafe(input);
    if (!res.ok) {
      setError(res.error);
      setOutput('');
      return;
    }
    setError(null);
    setOutput(res.text);
    void record(`DEC(${mode}): ${input.slice(0, 32)}`, res.text.slice(0, 48));
  };

  return (
    <div className="h-full flex flex-col gap-3 p-3.5 bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<CodecMode>
          ariaLabel="Encoding mode"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'base64', label: 'Base64 (UTF-8)' },
            { value: 'url', label: 'URL Component' },
          ]}
        />
        <div className="flex gap-1.5">
          <Button size="sm" variant="primary" onClick={handleEncode}>Encode</Button>
          <Button size="sm" variant="secondary" onClick={handleDecode}>Decode</Button>
        </div>
      </div>

      <textarea
        aria-label="Codec input"
        rows={4}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        className="w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code text-[var(--text)]"
      />

      {error && (
        <div className="text-xs text-[var(--danger)] rounded-[var(--radius-sm)] border border-[var(--danger)] px-2.5 py-1.5">
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col gap-1">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Output</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={!output}
            onClick={() => {
              void navigator.clipboard?.writeText(output);
              pushToast({ title: 'Copied output', tone: 'ok' });
            }}
          >
            <Copy className="w-3.5 h-3.5 mr-1" /> Copy
          </Button>
        </div>
        <textarea
          readOnly
          aria-label="Codec output"
          value={output}
          className="flex-1 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs font-mono-code text-[var(--heading)]"
        />
      </div>
    </div>
  );
}
