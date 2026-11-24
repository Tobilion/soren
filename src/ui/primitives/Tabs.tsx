import React from 'react';
import * as RadixTabs from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

export function Tabs({
  items,
  defaultValue,
  value,
  onValueChange,
  className,
}: TabsProps): React.ReactElement {
  const initial = defaultValue ?? items[0]?.id ?? '';
  return (
    <RadixTabs.Root
      defaultValue={value === undefined ? initial : undefined}
      value={value}
      onValueChange={onValueChange}
      className={cn('flex flex-col gap-3', className)}
    >
      <RadixTabs.List className="inline-flex items-center gap-1 border-b border-[var(--border)] pb-1">
        {items.map((item) => (
          <RadixTabs.Trigger
            key={item.id}
            value={item.id}
            className={cn(
              'min-h-8 px-3 py-1.5 text-sm font-medium rounded-[var(--btn-radius)] whitespace-nowrap shrink-0 cursor-pointer',
              'text-[var(--text-muted)] hover:text-[var(--text)]',
              'data-[state=active]:text-[var(--heading)] data-[state=active]:bg-[var(--surface-2)]',
              'transition-colors duration-[var(--dur-fast)]',
            )}
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content key={item.id} value={item.id} className="outline-none">
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
