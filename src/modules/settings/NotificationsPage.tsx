import React from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useNotificationStore } from '@/shell/Notifications/notificationStore';
import { Badge, Button, pushToast, Toggle } from '@/ui/primitives';

type BrowserPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

function readBrowserPermission(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export function NotificationsPage(): React.ReactElement {
  const items = useNotificationStore((s) => s.items);
  const dnd = useNotificationStore((s) => s.dnd);
  const setDnd = useNotificationStore((s) => s.setDnd);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const clearAll = useNotificationStore((s) => s.clearAll);

  const [permission, setPermission] = React.useState<BrowserPermissionState>(() =>
    readBrowserPermission(),
  );
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const unread = items.filter((i) => !i.read).length;

  const handleSendTest = async () => {
    pushToast({
      title: 'Soren Test Notification',
      description: dnd
        ? 'Logged to Notification Center (pop-up silenced by Do not disturb).'
        : 'In-app toast and Notification Center entry active.',
      tone: 'info',
      source: 'settings-test',
    });

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      setStatusMessage(
        'Browser Notification API is unsupported in this runtime; in-app center updated.',
      );
      return;
    }

    try {
      let current = window.Notification.permission;
      if (current === 'default') {
        current = await window.Notification.requestPermission();
      }
      setPermission(current);

      if (current === 'granted') {
        new window.Notification('Soren', {
          body: 'Browser notification permission is active.',
        });
        setStatusMessage('Native browser notification dispatched cleanly.');
      } else {
        setStatusMessage(
          'Browser notification permission is denied — Soren handled fallback safely via Notification Center.',
        );
      }
    } catch {
      setPermission(readBrowserPermission());
      setStatusMessage('Browser blocked prompt; fallback logged to Notification Center.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">
          Notifications
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Configure Do Not Disturb, Notification Center history, and browser alert permissions.
        </p>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--text)]">Do not disturb</p>
            <p className="text-xs text-[var(--text-muted)]">
              Silences floating pop-up toasts while still recording alerts in the Bell drawer.
            </p>
          </div>
          <Toggle checked={dnd} onCheckedChange={setDnd} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[var(--text)]">Browser Notifications</span>
              <Badge
                tone={
                  permission === 'granted'
                    ? 'ok'
                    : permission === 'denied' || permission === 'unsupported'
                      ? 'warn'
                      : 'neutral'
                }
              >
                {permission}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Permission-denied environments degrade gracefully without throwing errors.
            </p>
          </div>
          <Button size="sm" variant="primary" onClick={() => void handleSendTest()}>
            <Bell className="w-3.5 h-3.5" />
            Send test notification
          </Button>
        </div>

        {statusMessage && (
          <p
            role="status"
            className="text-xs text-[var(--text-muted)] bg-[var(--surface)] p-2.5 rounded-[var(--radius-sm)] border border-[var(--border)]"
          >
            {statusMessage}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <div className="text-xs text-[var(--text-muted)]">
          {items.length} stored alert{items.length === 1 ? '' : 's'} ({unread} unread)
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" disabled={unread === 0} onClick={markAllRead}>
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </Button>
          <Button size="sm" variant="ghost" disabled={items.length === 0} onClick={clearAll}>
            <Trash2 className="w-3.5 h-3.5" />
            Clear history
          </Button>
        </div>
      </div>
    </div>
  );
}
