import type { AppManifest } from '@/contract';
import { POWER_TOOL_PERMISSIONS } from '@/contract/powerTools';

export const portsManifest: AppManifest = {
  name: 'Port Manager',
  icon: 'ports',
  version: '0.1.0',
  accentHue: 190,
  minSize: { w: 560, h: 380 },
  defaultSize: { w: 900, h: 620 },
  permissions: [...POWER_TOOL_PERMISSIONS.ports],
  identity: {
    headerStyle: 'tabs',
    surface: 'default',
  },
};
