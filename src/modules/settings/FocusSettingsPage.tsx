import React from 'react';
import { Maximize2 } from 'lucide-react';
import { useFocusRuntime } from '@/services/focus/focusRuntime';
import { Button, Toggle } from '@/ui/primitives';

export function FocusSettingsPage(): React.ReactElement {
  const active = useFocusRuntime((s) => s.active);
  const settings = useFocusRuntime((s) => s.settings);
  const updateSettings = useFocusRuntime((s) => s.updateSettings);
  const setFocusScreenOpen = useFocusRuntime((s) => s.setFocusScreenOpen);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif-display text-2xl font-semibold text-[var(--heading)]">Focus &amp; Pomodoro</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Configure Do Not Disturb automation, window dimming, and Pomodoro defaults.
        </p>
      </div>

      <section className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
        <Toggle
          label="Enable Do Not Disturb automatically during Focus (High-priority reminders and alarms still show)"
          checked={settings.dndDuringFocus}
          onCheckedChange={(v) => updateSettings({ dndDuringFocus: v })}
        />
        <Toggle
          label="Dim non-active windows while focusing"
          checked={settings.dimOtherWindows}
          onCheckedChange={(v) => updateSettings({ dimOtherWindows: v })}
        />
        <div className="pt-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!active}
            onClick={() => setFocusScreenOpen(true)}
          >
            <Maximize2 className="w-3.5 h-3.5 mr-1.5" />
            {active ? 'Open Focus Screen Overlay' : 'Start a Focus session to launch Focus Screen'}
          </Button>
        </div>
      </section>
    </div>
  );
}
