import type { AppManifest } from '@/contract';

export const focusManifest: AppManifest = {
  name: 'Focus',
  icon: 'focus',
  version: '0.1.0',
  accentHue: 220,
  minSize: { w: 400, h: 320 },
  defaultSize: { w: 680, h: 480 },
  permissions: ['storage', 'notifications'],
  identity: {
    headerStyle: 'serif',
    surface: 'default',
  },
};
