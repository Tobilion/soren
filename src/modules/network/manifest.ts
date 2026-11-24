import type { AppManifest } from '@/contract';

export const networkManifest: AppManifest = {
  name: 'Network',
  icon: 'network',
  version: '0.1.0',
  accentHue: 95,
  minSize: { w: 280, h: 240 },
  defaultSize: { w: 680, h: 480 },
  permissions: ['storage', 'network.probe'],
  identity: {
    headerStyle: 'tabs',
    surface: 'default',
  },
};
