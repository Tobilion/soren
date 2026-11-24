import React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Bell, BellOff, CheckCheck, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Toggle } from '@/ui/primitives';
import { useNotificationStore } from './notificationStore';

export function NotificationCenter(): React.ReactElement | null {
  const open = useNotificationStore((s) => s.panelOpen);
  const items = useNotificationStore((s) => s.items);
  const dnd = useNotificationStore((s) => s.dnd);
  const setPanelOpen = useNotificationStore((s) => s.setPanelOpen);
  const setDnd = useNotificationStore((s) => s.setDnd);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const clearAll = useNotificationStore((s) => s.clearAll);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setPanelOpen]);

  if (!open) return null;

  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <aside
      role="dialog"
      aria-label="Notification Center"
      data-testid="notification-center"
      className="fixed right-4 top-11 z-[var(--z-popover)] w-88 max-w-[calc(100vw-2rem)] max-h-[72vh] flex flex-col rounded-[var(--radius-lg)] soren-glass overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          {dnd ? (
            <BellOff className="w-4 h-4 text-[var(--warn)]" aria-hidden="true" />
          ) : (
            <Bell className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          )}
          <h2 className="text-sm font-semibold text-[var(--heading)]">
            Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
          </h2>
        </div>

        <button
          type="button"
          aria-label="Close notifications"
          onClick={() => setPanelOpen(false)}
          className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-2)]/50">
        <Toggle checked={dnd} onCheckedChange={setDnd} label="Do not disturb" />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" disabled={unreadCount === 0} onClick={markAllRead}>
            <CheckCheck className="w-3.5 h-3.5" />
            Read all
          </Button>
          <Button size="sm" variant="ghost" disabled={items.length === 0} onClick={clearAll}>
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
        {items.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1">
            <p className="text-sm font-medium text-[var(--text)]">All caught up</p>
            <p className="text-xs text-[var(--text-muted)]">
              Alerts, scene runs, and reminders will appear here.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => markRead(item.id)}
              className={cn(
                'w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-start gap-2.5',
                item.read
                  ? 'opacity-70 hover:bg-[var(--surface-2)]/40'
                  : 'bg-[var(--accent-soft)]/35 hover:bg-[var(--accent-soft)]/55',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-1.5 w-2 h-2 rounded-full shrink-0',
                  item.read
                    ? 'bg-transparent border border-[var(--border-strong)]'
                    : 'bg-[var(--accent)]',
                )}
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--text)] truncate">{item.title}</p>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                    {formatDistanceToNow(item.createdAt, { addSuffix: true })}
                  </span>
                </div>
                {item.description && (
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                    {item.description}
                  </p>
                )}
              </div>
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
