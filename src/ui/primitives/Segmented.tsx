import React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  className?: string;
}

export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: SegmentedProps<T>): React.ReactElement {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1 p-1 rounded-[var(--btn-radius)]',
        'bg-[var(--surface-2)] border border-[var(--border)]',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={opt.disabled}
            onClick={() => onValueChange(opt.value)}
            className={cn(
              'min-h-8 px-3 py-1 text-xs font-medium rounded-[calc(var(--btn-radius)-3px)] whitespace-nowrap shrink-0 cursor-pointer',
              'transition-[background-color,color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)]',
              active
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]',
              opt.disabled && 'opacity-45 pointer-events-none',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
