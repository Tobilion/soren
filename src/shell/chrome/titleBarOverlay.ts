// Pure color helpers for matching the native Window Controls Overlay to the
// active Soren theme. The renderer reads computed CSS colors and sends an opaque
// composite because the overlay is drawn by the OS above the page.

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_PATTERN = /^#([0-9a-f]{3,8})$/i;
const RGB_PATTERN =
  /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i;

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseAlpha(value: string | undefined): number {
  if (!value) return 1;
  if (value.endsWith('%')) {
    return Math.min(1, Math.max(0, Number(value.slice(0, -1)) / 100));
  }
  return Math.min(1, Math.max(0, Number(value)));
}

export function parseCssColor(value: string): RgbaColor | null {
  const trimmed = value.trim();
  const hex = HEX_PATTERN.exec(trimmed);
  if (hex) {
    const digits = hex[1]!;
    if (digits.length === 3 || digits.length === 4) {
      const [r, g, b, a] = digits.split('').map((digit) => parseInt(digit + digit, 16));
      return {
        r: clampChannel(r ?? 0),
        g: clampChannel(g ?? 0),
        b: clampChannel(b ?? 0),
        a: digits.length === 4 ? (a ?? 255) / 255 : 1,
      };
    }
    if (digits.length === 6 || digits.length === 8) {
      const r = parseInt(digits.slice(0, 2), 16);
      const g = parseInt(digits.slice(2, 4), 16);
      const b = parseInt(digits.slice(4, 6), 16);
      const a = digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  const rgb = RGB_PATTERN.exec(trimmed);
  if (!rgb) return null;
  return {
    r: clampChannel(Number(rgb[1])),
    g: clampChannel(Number(rgb[2])),
    b: clampChannel(Number(rgb[3])),
    a: parseAlpha(rgb[4]),
  };
}

/** Composite a possibly translucent foreground over an opaque background. */
export function compositeOver(foreground: RgbaColor, background: RgbaColor): RgbaColor {
  const alpha = foreground.a + background.a * (1 - foreground.a);
  if (alpha <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: clampChannel(
      (foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / alpha,
    ),
    g: clampChannel(
      (foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / alpha,
    ),
    b: clampChannel(
      (foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / alpha,
    ),
    a: alpha,
  };
}

export function toOpaqueCss(color: RgbaColor): string {
  return `rgb(${clampChannel(color.r)}, ${clampChannel(color.g)}, ${clampChannel(color.b)})`;
}

export interface TitleBarOverlayColors {
  color: string;
  symbolColor: string;
}

export function resolveTitleBarOverlayColors(input: {
  topbarBg: string;
  pageBg: string;
  text: string;
}): TitleBarOverlayColors {
  const page = parseCssColor(input.pageBg) ?? { r: 244, g: 239, b: 230, a: 1 };
  const topbar = parseCssColor(input.topbarBg);
  const color = topbar ? toOpaqueCss(compositeOver(topbar, page)) : toOpaqueCss(page);
  return {
    color,
    symbolColor: input.text.trim() || '#1c1a17',
  };
}
