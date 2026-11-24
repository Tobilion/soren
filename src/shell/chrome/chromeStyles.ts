import type {
  LaunchSizePreset,
  PlatformOS,
  ResolvedWindowChromeStyle,
  WindowChromeStyle,
} from '@/contract';

export type ChromeButtonId = 'close' | 'minimize' | 'maximize' | 'zoom';

export interface ChromeStyleSpec {
  id: ResolvedWindowChromeStyle;
  name: string;
  tagline: string;
  titleBarHeightPx: number;
  controlsSide: 'left' | 'right';
  buttonOrder: ChromeButtonId[];
  titleAlign: 'center' | 'left';
  showAppIcon: boolean;
  defaultRadiusPx: number;
  doubleClickAction: 'zoom' | 'maximize';
  hasDividerBeforeControls: boolean;
}

export const CHROME_STYLES: Record<ResolvedWindowChromeStyle, ChromeStyleSpec> = {
  mac: {
    id: 'mac',
    name: 'Mac',
    tagline: 'Left controls, centered title',
    titleBarHeightPx: 36,
    controlsSide: 'left',
    buttonOrder: ['close', 'minimize', 'zoom'],
    titleAlign: 'center',
    showAppIcon: false,
    defaultRadiusPx: 16,
    doubleClickAction: 'zoom',
    hasDividerBeforeControls: false,
  },
  windows: {
    id: 'windows',
    name: 'Windows',
    tagline: 'Right caption buttons, compact bar',
    titleBarHeightPx: 32,
    controlsSide: 'right',
    buttonOrder: ['minimize', 'maximize', 'close'],
    titleAlign: 'left',
    showAppIcon: true,
    defaultRadiusPx: 8,
    doubleClickAction: 'maximize',
    hasDividerBeforeControls: true,
  },
  minimal: {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Monochrome square buttons, clean header',
    titleBarHeightPx: 36,
    controlsSide: 'right',
    buttonOrder: ['minimize', 'maximize', 'close'],
    titleAlign: 'left',
    showAppIcon: false,
    defaultRadiusPx: 12,
    doubleClickAction: 'maximize',
    hasDividerBeforeControls: true,
  },
};

export const LAUNCH_SIZE_SCALE: Record<LaunchSizePreset, number> = {
  compact: 0.85,
  comfortable: 1.0,
  large: 1.2,
};

export function resolveWindowChromeStyle(
  preference: WindowChromeStyle,
  readPlatformOS?: () => PlatformOS,
  isPlatformDetectionAvailable?: () => boolean,
): ResolvedWindowChromeStyle {
  if (preference !== 'auto') {
    return preference;
  }

  try {
    const available = isPlatformDetectionAvailable
      ? isPlatformDetectionAvailable()
      : typeof navigator !== 'undefined' || Boolean(readPlatformOS);

    if (!available || !readPlatformOS) {
      return 'mac';
    }

    const os = readPlatformOS();
    if (os === 'win32') return 'windows';
    if (os === 'darwin') return 'mac';
    if (os === 'linux' || os === 'unknown') return 'minimal';
    return 'mac';
  } catch {
    return 'mac';
  }
}
