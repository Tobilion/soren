import type { AppManifest } from '@/contract';

export const consoleManifest: AppManifest = {
  name: 'Console',
  icon: 'console',
  version: '0.1.0',
  accentHue: 140,
  minSize: { w: 420, h: 300 },
  defaultSize: { w: 640, h: 440 },
  permissions: ['process.spawn', 'fs.read', 'clipboard'],
  identity: {
    headerStyle: 'plain',
    surface: 'terminal',
  },
};
