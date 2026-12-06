import type { AppManifest } from '@/contract';
import { POWER_TOOL_PERMISSIONS } from '@/contract/powerTools';

export const secretsManifest: AppManifest = {
  name: 'Secret Scanner',
  icon: 'secrets',
  version: '0.1.0',
  accentHue: 8,
  minSize: { w: 520, h: 380 },
  defaultSize: { w: 820, h: 600 },
  permissions: [...POWER_TOOL_PERMISSIONS.secrets],
  identity: {
    headerStyle: 'tabs',
    surface: 'default',
  },
};
