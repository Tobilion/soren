import type { AppManifest } from '@/contract';
import { POWER_TOOL_PERMISSIONS } from '@/contract/powerTools';

export const launcherManifest: AppManifest = {
  name: 'Project Launcher',
  icon: 'launcher',
  version: '0.1.0',
  accentHue: 260,
  minSize: { w: 620, h: 420 },
  defaultSize: { w: 980, h: 680 },
  permissions: [...POWER_TOOL_PERMISSIONS.launcher],
  identity: {
    headerStyle: 'tabs',
    surface: 'default',
  },
};
