// Window state persistence (Phase 6a). State lives in `userData/windows.json`.
// Only size/position are persisted; the renderer owns the rest (z-order, workspace).

import fs from 'node:fs';
import { BrowserWindow } from 'electron';
import { resolveAppDataPath } from '@/core/paths';

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_STATE: WindowState = { x: 100, y: 100, width: 1440, height: 900 };

let mainWindow: BrowserWindow | null = null;

export function setMainWindow(win: BrowserWindow | null): void {
  mainWindow = win;
}

function stateFile(): string {
  return resolveAppDataPath('windows.json').resolved;
}

export function readWindowState(): WindowState {
  try {
    const raw = fs.readFileSync(stateFile(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<WindowState>;
    return {
      x: typeof parsed.x === 'number' ? parsed.x : DEFAULT_STATE.x,
      y: typeof parsed.y === 'number' ? parsed.y : DEFAULT_STATE.y,
      width: typeof parsed.width === 'number' && parsed.width > 0 ? parsed.width : DEFAULT_STATE.width,
      height: typeof parsed.height === 'number' && parsed.height > 0 ? parsed.height : DEFAULT_STATE.height,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function writeWindowState(state: WindowState): void {
  try {
    fs.mkdirSync(stateFile().split(/[\\/]/).slice(0, -1).join('\\'), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Persistence is best-effort; the session still works without it.
  }
}

export function saveWindowState(win: BrowserWindow | null): void {
  const target = win ?? mainWindow;
  if (!target || target.isDestroyed()) return;
  const bounds = target.getBounds();
  writeWindowState({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height });
  const onSave = () => {
    if (!target.isDestroyed()) writeWindowState(target.getBounds());
  };
  target.on('close', onSave);
  target.on('resize', onSave);
  target.on('move', onSave);
}
