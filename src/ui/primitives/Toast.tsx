import React from 'react';
import { X } from 'lucide-react';
import { create } from 'zustand';
import { cn } from '@/lib/utils';

export type ToastTone = 'info' | 'ok' | 'warn' | 'danger';
export type ToastPriority = 'normal' | 'high' | 'alarm';

export interface ToastInput {
  title: string;
  description?: string;
  tone: ToastTone;
  priority?: ToastPriority;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
  logToCenter?: boolean;
  source?: string;
}

export interface ToastItem extends Omit<ToastInput, 'durationMs'> {
  id: string;
  durationMs: number;
  priority: ToastPriority;
}

interface ToastBridge {
  shouldSuppressPopup: (toast: ToastItem) => boolean;
  onToastPushed: (toast: ToastItem) => void;
}

let bridge: ToastBridge | null = null;

export function registerToastBridge(next: ToastBridge | null): void {
  bridge = next;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (toast: ToastInput) => string;
  dismiss: (id: string) => void;
  clearAll: () => void;
}

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  push: (input) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      tone: input.tone,
      priority: input.priority ?? 'normal',
      actionLabel: input.actionLabel,
      onAction: input.onAction,
      durationMs: input.durationMs ?? 4500,
      logToCenter: input.logToCenter ?? true,
      source: input.source,
    };

    if (item.logToCenter !== false) {
      bridge?.onToastPushed(item);
    }

    if (bridge?.shouldSuppressPopup(item)) {
      return id;
    }

    const existing = get().toasts.find(
      (t) => t.title === input.title && t.description === input.description,
    );
    if (existing) {
      return existing.id;
    }

    set((state) => ({ toasts: [...state.toasts.slice(-3), item] }));
    return id;
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  clearAll: () => set({ toasts: [] }),
}));

export function pushToast(toast: ToastInput): string {
  return useToastStore.getState().push(toast);
}

function ToastCard({ item }: { item: ToastItem }): React.ReactElement {
  const dismiss = useToastStore((s) => s.dismiss);
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    if (paused || item.durationMs <= 0) return;
    const timer = window.setTimeout(() => dismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [dismiss, item.durationMs, item.id, paused]);

  const toneAccent = {
    info: 'text-[var(--accent)]',
    ok: 'text-[var(--ok)]',
    warn: 'text-[var(--warn)]',
    danger: 'text-[var(--danger)]',
  }[item.tone];

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn(
        'pointer-events-auto w-80 rounded-[var(--radius-md)] soren-glass p-3.5',
        'flex items-start justify-between gap-3',
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-semibold text-[var(--text)] leading-snug">{item.title}</p>
        {item.description && (
          <p className="text-xs text-[var(--text-muted)] leading-snug">{item.description}</p>
        )}
        {item.actionLabel && item.onAction && (
          <button
            type="button"
            onClick={() => {
              item.onAction?.();
              dismiss(item.id);
            }}
            className={cn('text-xs font-medium hover:underline cursor-pointer pt-0.5', toneAccent)}
          >
            {item.actionLabel}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label={`Dismiss ${item.title}`}
        onClick={() => dismiss(item.id)}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function ToastViewport(): React.ReactElement | null {
  const toasts = useToastStore((s) => s.toasts);
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 top-12 z-[var(--z-toast)] flex flex-col gap-2"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  );
}
