import React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export interface MenuItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface MenuProps {
  trigger: React.ReactNode;
  items: MenuItem[];
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function Menu({
  trigger,
  items,
  align = 'end',
  side,
  open,
  onOpenChange,
}: MenuProps): React.ReactElement {
  return (
    <DropdownMenu.Root open={open} onOpenChange={onOpenChange}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          side={side}
          sideOffset={6}
          className={cn(
            'z-[var(--z-popover)] min-w-[180px] p-1.5 rounded-[var(--radius-md)]',
            'bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-md)]',
          )}
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.id}
              disabled={item.disabled}
              onSelect={item.onSelect}
              className={cn(
                'flex items-center justify-between gap-4 min-h-8 px-2.5 py-1.5 text-sm rounded-[var(--radius-sm)]',
                'outline-none cursor-pointer select-none',
                item.danger
                  ? 'text-[var(--danger)] data-[highlighted]:bg-[var(--danger-soft)]'
                  : 'text-[var(--text)] data-[highlighted]:bg-[var(--surface-2)]',
                item.disabled && 'opacity-45 pointer-events-none',
              )}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <span className="text-xs font-mono-code text-[var(--text-muted)]">
                  {item.shortcut}
                </span>
              )}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
