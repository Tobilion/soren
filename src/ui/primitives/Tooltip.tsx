import React from 'react';
import * as RadixTooltip from '@radix-ui/react-tooltip';

export function TooltipProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  return <RadixTooltip.Provider delayDuration={300}>{children}</RadixTooltip.Provider>;
}

export interface TooltipProps extends Omit<React.HTMLAttributes<HTMLElement>, 'content'> {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}

export const Tooltip = React.forwardRef<HTMLButtonElement, TooltipProps>(
  ({ content, children, side = 'top', ...triggerProps }, ref): React.ReactElement => {
    return (
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild ref={ref} {...triggerProps}>
          {children}
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            sideOffset={8}
            className="z-[var(--z-popover)] px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] shadow-[var(--shadow-sm)] select-none"
          >
            {content}
            <RadixTooltip.Arrow className="fill-[var(--surface)]" />
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    );
  },
);
Tooltip.displayName = 'Tooltip';
