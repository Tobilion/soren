import React from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/ui/primitives';

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  busy?: boolean;
  placeholder: string;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  disabled = false,
  busy = false,
  placeholder,
}: ChatComposerProps): React.ReactElement {
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`;
  }, [value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!disabled && value.trim()) onSend();
  };

  const canSend = !disabled && value.trim().length > 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
      className="border-t border-[var(--border)] bg-[var(--surface)] p-3"
    >
      <div className="flex items-end gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-2 focus-within:border-[var(--accent)]">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Console command input"
          data-testid="console-command-input"
          className="flex-1 min-w-0 resize-none bg-transparent px-1 py-1.5 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={!canSend}
          data-testid="console-interpret-btn"
          aria-label={busy ? 'Console is busy' : 'Send message'}
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          {busy ? 'Working…' : 'Send'}
        </Button>
      </div>
      <p className="mt-1.5 px-1 text-[10px] text-[var(--text-muted)]">
        Enter sends · Shift+Enter adds a line · nothing runs until you choose Run
      </p>
    </form>
  );
}
