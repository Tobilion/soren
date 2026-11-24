import type { AppManifest } from '@/contract';

export const settingsManifest: AppManifest = {
  name: 'Settings',
  icon: 'settings',
  version: '0.1.0',
  accentHue: 22,
  minSize: { w: 620, h: 480 },
  defaultSize: { w: 880, h: 660 },
  permissions: ['storage'],
  identity: {
    headerStyle: 'serif',
    surface: 'default',
  },
};
