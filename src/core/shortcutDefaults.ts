export type ShortcutId =
  | 'palette.open'
  | 'ask.focus'
  | 'home.show'
  | 'window.close'
  | 'window.minimize'
  | 'window.fullscreen'
  | 'workspace.1'
  | 'workspace.2'
  | 'workspace.3'
  | 'workspace.4'
  | 'workspace.5'
  | 'workspace.6'
  | 'workspace.7'
  | 'workspace.8'
  | 'workspace.9';

export interface ShortcutDefaultEntry {
  id: ShortcutId;
  label: string;
  category: 'Navigation' | 'Windows' | 'Workspaces';
  combo: string;
}

export const DEFAULT_SHORTCUTS: readonly ShortcutDefaultEntry[] = [
  { id: 'palette.open', label: 'Open Command Palette', category: 'Navigation', combo: 'Ctrl+K' },
  { id: 'ask.focus', label: 'Focus Home Ask Bar', category: 'Navigation', combo: '/' },
  { id: 'home.show', label: 'Show Home Desktop', category: 'Navigation', combo: 'Alt+H' },
  { id: 'window.close', label: 'Close Active Window', category: 'Windows', combo: 'Ctrl+W' },
  { id: 'window.minimize', label: 'Minimize Active Window', category: 'Windows', combo: 'Ctrl+M' },
  {
    id: 'window.fullscreen',
    label: 'Toggle Active Window Fullscreen',
    category: 'Windows',
    combo: 'Ctrl+Enter',
  },
  { id: 'workspace.1', label: 'Switch to Workspace 1', category: 'Workspaces', combo: 'Ctrl+1' },
  { id: 'workspace.2', label: 'Switch to Workspace 2', category: 'Workspaces', combo: 'Ctrl+2' },
  { id: 'workspace.3', label: 'Switch to Workspace 3', category: 'Workspaces', combo: 'Ctrl+3' },
  { id: 'workspace.4', label: 'Switch to Workspace 4', category: 'Workspaces', combo: 'Ctrl+4' },
  { id: 'workspace.5', label: 'Switch to Workspace 5', category: 'Workspaces', combo: 'Ctrl+5' },
  { id: 'workspace.6', label: 'Switch to Workspace 6', category: 'Workspaces', combo: 'Ctrl+6' },
  { id: 'workspace.7', label: 'Switch to Workspace 7', category: 'Workspaces', combo: 'Ctrl+7' },
  { id: 'workspace.8', label: 'Switch to Workspace 8', category: 'Workspaces', combo: 'Ctrl+8' },
  { id: 'workspace.9', label: 'Switch to Workspace 9', category: 'Workspaces', combo: 'Ctrl+9' },
] as const;

export const RESERVED_SHORTCUTS: readonly string[] = [
  'Ctrl+R',
  'Ctrl+T',
  'Ctrl+N',
  'Ctrl+L',
  'Ctrl+Tab',
  'Ctrl+Shift+I',
  'F5',
  'F12',
] as const;

export const GALLERY_SAMPLE_SHORTCUT = 'Ctrl+D';

export function getDefaultShortcutCombo(id: ShortcutId): string {
  const found = DEFAULT_SHORTCUTS.find((entry) => entry.id === id);
  return found?.combo ?? '';
}
