import type { PlatformOS, PlatformService } from '@/contract';

export function detectPlatformFromStrings(platformStr: string, userAgent: string): PlatformOS {
  const combined = `${platformStr} ${userAgent}`.toLowerCase();
  if (!combined.trim()) return 'unknown';
  if (combined.includes('win')) return 'win32';
  if (
    combined.includes('mac') ||
    combined.includes('darwin') ||
    combined.includes('iphone') ||
    combined.includes('ipad')
  ) {
    return 'darwin';
  }
  if (combined.includes('linux') || combined.includes('x11') || combined.includes('cros')) {
    return 'linux';
  }
  return 'unknown';
}

export class MockPlatformService implements PlatformService {
  constructor(private readonly reader?: () => { platform?: string; userAgent?: string } | null) {}

  getOS(): PlatformOS {
    if (this.reader) {
      const info = this.reader();
      if (!info) return 'unknown';
      return detectPlatformFromStrings(info.platform ?? '', info.userAgent ?? '');
    }

    if (typeof navigator === 'undefined') {
      return 'unknown';
    }

    const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData;
    const platformStr = uaData?.platform ?? navigator.platform ?? '';
    const userAgent = navigator.userAgent ?? '';
    return detectPlatformFromStrings(platformStr, userAgent);
  }
}
