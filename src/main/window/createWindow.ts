// Secure BrowserWindow creation for the Stage A renderer (Electron rule 5 of Phase 6a).
//
// Security invariants (see docs/CSP_NOTES.md):
//   - contextIsolation: true, nodeIntegration: false, sandbox: true
//   - webSecurity: true, no remote module, no autoDarkMode etc.
//   - navigation & window.open blocked except allow-listed (Soren_DEV_URL in dev).
//   - CSP via meta tag (see `docs/CSP_NOTES.md` §3 + index.html).
//   - Custom frameless title: the Stage A shell draws its own chrome, so the native
//     OS frame is kept for 6a (decision recorded in docs/DECISIONS.md).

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

export function createWindow(options: CreateWindowOptions = {}): BrowserWindow {
  const isDev = Boolean(process.env.SOREN_DEV_URL);
  const win = new BrowserWindow({
    x: options.x,
    y: options.y,
    width: options.width ?? 1440,
    height: options.height ?? 900,
    minWidth: 480,
    minHeight: 360,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      preload: path.join(__dirname, '../preload/preload.js'),
    },
  });

  // Block navigation except the allow-listed origins (renderer + dev server).
  win.webContents.on('will-navigate', (event, url) => {
    if (!allowedOrigin(url)) {
      event.preventDefault();
    }
  });

  // window.open is denied; renderer uses the in-app workspace instead.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  void isDev;
  return win;
}
