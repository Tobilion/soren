import React from 'react';
import { cn } from '@/lib/utils';

export interface SkeletonProps {
  className?: string;
  shape?: 'line' | 'circle' | 'block';
}

export function Skeleton({ className, shape = 'line' }: SkeletonProps): React.ReactElement {
  const shapeClass = {
    line: 'h-3.5 w-full rounded-[var(--radius-sm)]',
    circle: 'h-12 w-12 rounded-full',
    block: 'h-24 w-full rounded-[var(--radius-md)]',
  }[shape];

  return (
    <div
      aria-hidden="true"
      className={cn('bg-[var(--surface-2)] soren-skeleton-shimmer', shapeClass, className)}
    />
  );
}
