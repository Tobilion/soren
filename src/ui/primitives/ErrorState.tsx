import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export interface ErrorStateProps {
  title: string;
  message?: string;
  details?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title,
  message,
  details,
  onRetry,
  retryLabel = 'Retry',
  className,
}: ErrorStateProps): React.ReactElement {
  const [showDetails, setShowDetails] = React.useState(false);

  return (
    <div className={cn('flex items-center justify-center p-6 h-full min-h-[180px]', className)}>
      <div
        role="alert"
        className="w-full max-w-sm rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--danger-soft)] p-5 text-center space-y-3"
      >
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[var(--text)]">{title}</h3>
          {message && <p className="text-sm text-[var(--text-muted)]">{message}</p>}
        </div>

        <div className="flex items-center justify-center gap-2">
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
          {details && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
            >
              Details
              {showDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </Button>
          )}
        </div>

        {showDetails && details && (
          <pre className="mt-2 p-2.5 text-left text-xs font-mono-code rounded-[var(--radius-sm)] bg-[var(--surface)] text-[var(--text-muted)] border border-[var(--border)] overflow-x-auto whitespace-pre-wrap break-words">
            {details}
          </pre>
        )}
      </div>
    </div>
  );
}
