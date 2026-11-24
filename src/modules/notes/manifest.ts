import type { AppManifest } from '@/contract';

export const notesManifest: AppManifest = {
  name: 'Notes',
  icon: 'notes',
  version: '0.1.0',
  accentHue: 28,
  minSize: { w: 460, h: 340 },
  defaultSize: { w: 1040, h: 600 },
  permissions: ['storage', 'fs.read', 'fs.write'],
  identity: {
    headerStyle: 'serif',
    surface: 'paper',
  },
};
