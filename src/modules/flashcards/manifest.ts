import type { AppManifest } from '@/contract';

export const flashcardsManifest: AppManifest = {
  name: 'Flashcards',
  icon: 'flashcards',
  version: '0.1.0',
  accentHue: 255,
  minSize: { w: 400, h: 300 },
  defaultSize: { w: 660, h: 460 },
  permissions: ['storage', 'fs.read'],
  identity: {
    headerStyle: 'serif',
    surface: 'default',
  },
};
