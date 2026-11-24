import React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  tone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'accent';
  className?: string;
}

export function Badge({
  children,
  tone = 'neutral',
  className,
  ...rest
}: BadgeProps): React.ReactElement {
  const toneClass = {
    neutral: 'bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--border)]',
    ok: 'bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--border)]',
    warn: 'bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--border)]',
    danger: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--border)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--border)]',
  }[tone];

  return (
    <span
      {...rest}
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0',
        'rounded-[var(--radius-sm)] border tabular-nums',
        toneClass,
        className,
      )}
    >
      {children}
    </span>
  );
}
