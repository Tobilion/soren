import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  description?: string;
  illustration?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  illustration,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps): React.ReactElement {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center p-6 gap-4 h-full min-h-[200px]',
        className,
      )}
    >
      {illustration && (
        <div className="text-[var(--text-muted)] opacity-85" aria-hidden="true">
          {illustration}
        </div>
      )}
      <div className="max-w-xs space-y-1.5">
        <h3 className="font-serif-display text-2xl font-semibold leading-tight text-[var(--heading)]">
          {title}
        </h3>
        {description && (
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
        )}
      </div>
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
