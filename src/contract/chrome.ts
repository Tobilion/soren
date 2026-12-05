import { z } from 'zod';

export const WindowChromeStyleSchema = z.enum(['auto', 'mac', 'windows', 'minimal']);
export type WindowChromeStyle = z.infer<typeof WindowChromeStyleSchema>;

export const ResolvedWindowChromeStyleSchema = z.enum(['mac', 'windows', 'minimal']);
export type ResolvedWindowChromeStyle = z.infer<typeof ResolvedWindowChromeStyleSchema>;

export const PlatformOsSchema = z.enum(['win32', 'darwin', 'linux', 'unknown']);
export type PlatformOS = z.infer<typeof PlatformOsSchema>;

export const LaunchSizePresetSchema = z.enum(['compact', 'comfortable', 'large']);
export type LaunchSizePreset = z.infer<typeof LaunchSizePresetSchema>;

export const DockVisibilitySchema = z.enum(['always', 'auto-hide', 'hidden']);
export type DockVisibility = z.infer<typeof DockVisibilitySchema>;

export const WindowSettingsSchema = z.object({
  version: z.literal(1).default(1),
  style: WindowChromeStyleSchema.default('mac'),
  snapEnabled: z.boolean().default(true),
  snapTolerancePx: z.number().int().min(8).max(64).default(24),
  launchSize: LaunchSizePresetSchema.default('comfortable'),
});

export type WindowSettings = z.infer<typeof WindowSettingsSchema>;

export interface PlatformService {
  getOS(): PlatformOS;
}
