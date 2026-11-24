import React from 'react';
import type { WindowProps } from '@/contract';
import { eventBus } from '@/core/eventBus';
import { cn } from '@/lib/utils';
import { AboutPage } from './AboutPage';
import { AppearancePage, AppearancePreview } from './AppearancePage';
import { BackupPage } from './BackupPage';
import { DeveloperPage } from './DeveloperPage';
import { FocusSettingsPage } from './FocusSettingsPage';
import { LayoutPage } from './LayoutPage';
import { NotificationsPage } from './NotificationsPage';
import { ShortcutsPage } from './ShortcutsPage';
import { StubPage } from './StubPage';
import { WindowsPage } from './WindowsPage';

type SettingsNavId =
  | 'appearance'
  | 'layout'
  | 'windows'
  | 'shortcuts'
  | 'focus'
  | 'notifications'
  | 'ai'
  | 'backup'
  | 'developer'
  | 'about';

const NAV_ITEMS: Array<{ id: SettingsNavId; label: string }> = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'layout', label: 'Layout' },
  { id: 'windows', label: 'Windows' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'focus', label: 'Focus' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'ai', label: 'AI' },
  { id: 'backup', label: 'Backup' },
  { id: 'developer', label: 'Developer' },
  { id: 'about', label: 'About' },
];

export function SettingsWindow(_props: WindowProps): React.ReactElement {
  const [activeNav, setActiveNav] = React.useState<SettingsNavId>('appearance');

  React.useEffect(() => {
    return eventBus.on('settings.navigate', ({ page }) => {
      if (NAV_ITEMS.some((item) => item.id === page)) {
        setActiveNav(page as SettingsNavId);
      }
    });
  }, []);

  return (
    <div className="flex h-full min-h-0">
      {/* Left navigation sidebar */}
      <aside className="w-44 shrink-0 border-r border-[var(--border)] bg-[var(--surface-2)]/50 p-3 flex flex-col gap-1">
        <span className="px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">Settings</span>
        <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveNav(item.id)}
                className={cn(
                  'flex items-center justify-between min-h-8 px-2.5 py-1.5 text-sm rounded-[var(--radius-sm)] cursor-pointer transition-colors text-left',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text)] font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                )}
              >
                <span>{item.label}</span>
                {active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main 1- or 2-column content area matching 3-column Appearance layout */}
      <div className="flex-1 min-w-0 overflow-y-auto p-5">
        {activeNav === 'appearance' ? (
          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 h-full">
            <AppearancePreview />
            <AppearancePage />
          </div>
        ) : activeNav === 'developer' ? (
          <DeveloperPage />
        ) : activeNav === 'about' ? (
          <AboutPage />
        ) : activeNav === 'layout' ? (
          <LayoutPage />
        ) : activeNav === 'windows' ? (
          <WindowsPage />
        ) : activeNav === 'shortcuts' ? (
          <ShortcutsPage />
        ) : activeNav === 'focus' ? (
          <FocusSettingsPage />
        ) : activeNav === 'notifications' ? (
          <NotificationsPage />
        ) : activeNav === 'ai' ? (
          <StubPage
            title="Local AI"
            phase={5}
            summary="Optional local Ollama provider settings (disabled in Stage A)."
          />
        ) : (
          <BackupPage />
        )}
      </div>
    </div>
  );
}
