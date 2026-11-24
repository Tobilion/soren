import React from 'react';
import { cn } from '@/lib/utils';

export function Kbd({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center min-h-5 min-w-5 px-1.5 py-0.5',
        'text-[11px] font-mono-code font-medium text-[var(--text-muted)]',
        'bg-[var(--surface-2)] border border-[var(--border)] rounded-[6px]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
