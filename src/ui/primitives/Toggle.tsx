import React from 'react';
import * as Switch from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

export interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  id?: string;
  'data-testid'?: string;
}

export function Toggle({
  checked,
  onCheckedChange,
  label,
  ariaLabel,
  disabled,
  id,
  'data-testid': testId,
}: ToggleProps): React.ReactElement {
  const generatedId = React.useId();
  const controlId = id ?? generatedId;

  return (
    <div className="inline-flex items-center gap-2.5 min-h-8">
      <Switch.Root
        id={controlId}
        aria-label={ariaLabel}
        data-testid={testId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[var(--border)]',
          'transition-colors duration-[var(--dur-fast)] ease-[var(--ease-out)]',
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)]',
          disabled && 'opacity-45 cursor-not-allowed',
        )}
      >
        <Switch.Thumb
          className={cn(
            'pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)]',
            checked
              ? 'translate-x-5.5 bg-[var(--accent-contrast)]'
              : 'translate-x-1 bg-[var(--text-muted)]',
          )}
        />
      </Switch.Root>
      {label && (
        <label
          htmlFor={controlId}
          className="text-sm text-[var(--text)] cursor-pointer select-none"
        >
          {label}
        </label>
      )}
    </div>
  );
}
