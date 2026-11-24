import React from 'react';
import { cn } from '@/lib/utils';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'ghost' | 'secondary' | 'primary';
  size?: 'sm' | 'md';
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    { className, label, variant = 'ghost', size = 'md', type = 'button', children, ...props },
    ref,
  ) => {
    const sizeClass = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
    const variantClass = {
      ghost: 'bg-transparent text-[var(--text)] hover:bg-[var(--surface-2)]',
      secondary:
        'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--border-strong)]',
      primary: 'bg-[var(--accent)] text-[var(--accent-contrast)] hover:brightness-95',
    }[variant];

    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={cn(
          'inline-flex items-center justify-center shrink-0 rounded-[var(--btn-radius)]',
          'transition-[transform,background-color,border-color] duration-[var(--dur-fast)] ease-[var(--ease-out)]',
          'active:scale-95 disabled:opacity-45 disabled:pointer-events-none cursor-pointer',
          sizeClass,
          variantClass,
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
IconButton.displayName = 'IconButton';
