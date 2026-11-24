import React from 'react';
import type { WidgetProps } from '@/contract';
import { useThemeStore } from '@/shell/theme/themeStore';
import { Button } from '@/ui/primitives';

export function SettingsWidget({ onExpand }: WidgetProps): React.ReactElement {
  const settings = useThemeStore((s) => s.settings);

  return (
    <div className="p-4 flex flex-col justify-between h-full">
      <div className="space-y-1">
        <h3 className="font-serif-display text-xl font-semibold text-[var(--heading)]">Theme</h3>
        <p className="text-xs text-[var(--text-muted)] capitalize">
          {settings.themeId} · {settings.accentId} · {settings.glass}
        </p>
      </div>
      <Button size="sm" variant="secondary" onClick={onExpand}>
        Open Settings
      </Button>
    </div>
  );
}
