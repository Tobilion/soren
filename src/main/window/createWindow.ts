// Secure BrowserWindow creation for the Stage A renderer (Electron rule 5 of Phase 6a).
//
// Security invariants (see docs/CSP_NOTES.md):
//   - contextIsolation: true, nodeIntegration: false, sandbox: true
//   - webSecurity: true, no remote module, no autoDarkMode etc.
//   - navigation & window.open blocked except allow-listed (Soren_DEV_URL in dev).
//   - CSP via meta tag (see `docs/CSP_NOTES.md` §3 + index.html).
//   - Phase 8h: the native title bar is hidden and merged into the Soren TopBar.
//     Windows/Linux draw their native controls through `titleBarOverlay`; macOS
//     (not a packaged target today) keeps its traffic lights over the same bar.
//     The renderer only reports theme colors and never receives window-control
//     privileges.

import path from 'node:path';
import { BrowserWindow } from 'electron';

function allowedOrigin(url: string): boolean {
  const allowed = new Set<string>([
    'file://',
    'app://soren',
  ]);
  for (const origin of [process.env.SOREN_DEV_URL, 'http://localhost:3000', 'http://localhost:5173']) {
    if (origin) allowed.add(new URL(origin).origin);
  }
  const parsed = new URL(url);
  return allowed.has(parsed.origin) || allowed.has(parsed.protocol);
}

export interface CreateWindowOptions {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

/** Dev loads the Vite server; packaged builds load the built renderer from dist/. */
export function resolveRendererTarget(
  dirname: string,
  devUrl?: string,
): { kind: 'url'; url: string } | { kind: 'file'; file: string } {
  return devUrl
    ? { kind: 'url', url: devUrl }
    : { kind: 'file', file: path.join(dirname, '../index.html') };
}

// The Soren TopBar is 36 CSS px tall (`--topbar-height` in src/ui/tokens.css).
// The native overlay must use the same height so its buttons sit inside the bar.
const TITLEBAR_OVERLAY_HEIGHT = 36;

export function createWindow(options: CreateWindowOptions = {}): BrowserWindow {
  const win = new BrowserWindow({
    x: options.x,
    y: options.y,
    width: options.width ?? 1440,
    height: options.height ?? 900,
    minWidth: 480,
    minHeight: 360,
    icon: path.join(__dirname, '../../assets/icon.ico'),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      // The renderer replaces these with the active theme's colors on first paint.
      color: '#f4efe6',
      symbolColor: '#1c1a17',
      height: TITLEBAR_OVERLAY_HEIGHT,
    },
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      preload: path.join(__dirname, '../preload/preload.cjs'),
    },
  });

  // Dev loads the Vite server; packaged builds load the built renderer from dist/.
  const target = resolveRendererTarget(__dirname, process.env.SOREN_DEV_URL);
  if (target.kind === 'url') void win.loadURL(target.url);
  else void win.loadFile(target.file);

  // Block navigation except the allow-listed origins (renderer + dev server).
  win.webContents.on('will-navigate', (event, url) => {
    if (!allowedOrigin(url)) {
      event.preventDefault();
    }
  });

  // window.open is denied; renderer uses the in-app workspace instead.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  return win;
}
