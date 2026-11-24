import { DEFAULT_SHORTCUTS, RESERVED_SHORTCUTS, type ShortcutId } from './shortcutDefaults';

export interface ShortcutBinding {
  id: ShortcutId;
  label: string;
  category: 'Navigation' | 'Windows' | 'Workspaces';
  combo: string;
  defaultCombo: string;
}

export interface KeyEventLike {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
}

const MODIFIER_NAMES = new Set(['control', 'ctrl', 'meta', 'alt', 'shift', 'os']);

export function normalizeCombo(raw: string): string {
  const parts = raw
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';

  const modifiers: string[] = [];
  let mainKey = '';

  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'meta') {
      if (!modifiers.includes('Ctrl')) modifiers.push('Ctrl');
    } else if (low === 'alt' || low === 'option') {
      if (!modifiers.includes('Alt')) modifiers.push('Alt');
    } else if (low === 'shift') {
      if (!modifiers.includes('Shift')) modifiers.push('Shift');
    } else if (low === ' ') {
      mainKey = 'Space';
    } else if (low === 'enter') {
      mainKey = 'Enter';
    } else if (low === 'escape' || low === 'esc') {
      mainKey = 'Esc';
    } else if (low === 'tab') {
      mainKey = 'Tab';
    } else if (/^f\d{1,2}$/.test(low)) {
      mainKey = low.toUpperCase();
    } else if (part.length === 1) {
      mainKey = part.toUpperCase();
    } else {
      mainKey = part.charAt(0).toUpperCase() + part.slice(1);
    }
  }

  if (!mainKey) return '';
  return modifiers.length > 0 ? `${modifiers.join('+')}+${mainKey}` : mainKey;
}

export function eventToCombo(e: KeyEventLike): string | null {
  const lowKey = e.key.toLowerCase();
  if (MODIFIER_NAMES.has(lowKey)) return null;

  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');

  let keyName = e.key;
  if (lowKey === ' ') keyName = 'Space';
  else if (lowKey === 'enter') keyName = 'Enter';
  else if (lowKey === 'escape') keyName = 'Esc';
  else if (lowKey === 'tab') keyName = 'Tab';
  else if (/^f\d{1,2}$/.test(lowKey)) keyName = lowKey.toUpperCase();
  else if (e.key.length === 1) keyName = e.key.toUpperCase();

  return mods.length > 0 ? `${mods.join('+')}+${keyName}` : keyName;
}

export function isReservedCombo(combo: string): boolean {
  const normalized = normalizeCombo(combo);
  return RESERVED_SHORTCUTS.some((r) => normalizeCombo(r) === normalized);
}

export function createInitialBindings(): ShortcutBinding[] {
  return DEFAULT_SHORTCUTS.map((entry) => ({
    id: entry.id,
    label: entry.label,
    category: entry.category,
    combo: normalizeCombo(entry.combo),
    defaultCombo: normalizeCombo(entry.combo),
  }));
}

export function matchShortcutEvent(
  e: KeyEventLike,
  bindings: ShortcutBinding[],
): ShortcutId | null {
  const combo = eventToCombo(e);
  if (!combo) return null;
  const normalized = normalizeCombo(combo);
  const found = bindings.find((b) => normalizeCombo(b.combo) === normalized);
  return found?.id ?? null;
}
