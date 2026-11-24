import type { AppManifest } from '@/contract';

export const remindersManifest: AppManifest = {
  name: 'Reminders',
  icon: 'reminders',
  version: '0.1.0',
  accentHue: 18,
  minSize: { w: 440, h: 320 },
  defaultSize: { w: 820, h: 580 },
  permissions: ['storage', 'notifications'],
  identity: {
    headerStyle: 'serif',
    surface: 'default',
  },
};
