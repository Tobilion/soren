import React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-xs font-medium text-[var(--text-muted)]">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            'min-h-9 w-full px-3 py-1.5 text-sm rounded-[var(--btn-radius)]',
            'bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-muted)]',
            'border border-[var(--border)] focus:border-[var(--accent)] focus:outline-none',
            'transition-colors duration-[var(--dur-fast)]',
            error && 'border-[var(--danger)]',
            className,
          )}
          {...props}
        />
        {error && <span className="text-xs text-[var(--danger)]">{error}</span>}
      </div>
    );
  },
);
Input.displayName = 'Input';
