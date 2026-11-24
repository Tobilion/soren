import type { AppManifest } from '@/contract';

export const toolboxManifest: AppManifest = {
  name: 'Toolbox',
  icon: 'toolbox',
  version: '0.1.0',
  accentHue: 185,
  minSize: { w: 400, h: 320 },
  defaultSize: { w: 660, h: 480 },
  permissions: ['storage'],
  identity: {
    headerStyle: 'plain',
    surface: 'default',
  },
};
