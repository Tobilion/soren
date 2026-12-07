import type { AppManifest } from '@/contract';
import { POWER_TOOL_PERMISSIONS } from '@/contract/powerTools';

export const logsManifest: AppManifest = {
  name: 'Log Watcher',
  icon: 'logs',
  version: '0.1.0',
  accentHue: 150,
  minSize: { w: 560, h: 380 },
  defaultSize: { w: 940, h: 640 },
  permissions: [...POWER_TOOL_PERMISSIONS.logs],
  identity: {
    headerStyle: 'tabs',
    surface: 'default',
  },
};
