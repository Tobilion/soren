import React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'md', type = 'button', ...props }, ref) => {
    const sizeClasses = {
      sm: 'min-h-8 px-3 py-1.5 text-xs',
      md: 'min-h-9 px-4 py-2 text-sm',
      lg: 'min-h-10 px-5 py-2.5 text-sm',
    }[size];

    const variantClasses = {
      primary:
        'bg-[var(--accent)] text-[var(--accent-contrast)] border border-transparent hover:brightness-95 active:scale-[0.98]',
      secondary:
        'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)] active:scale-[0.98]',
      ghost:
        'bg-transparent text-[var(--text)] border border-transparent hover:bg-[var(--surface-2)] active:scale-[0.98]',
      danger:
        'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)] hover:brightness-95 active:scale-[0.98]',
    }[variant];

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0',
          'rounded-[var(--btn-radius)] transition-[transform,background-color,border-color,opacity]',
          'duration-[var(--dur-fast)] ease-[var(--ease-out)]',
          'disabled:opacity-45 disabled:pointer-events-none cursor-pointer',
          sizeClasses,
          variantClasses,
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
