// Single-instance focus helper tests (Phase 6e, item 6).

import { describe, expect, it, vi } from 'vitest';
import { focusWindow, type FocusableWindow } from '../windowFocus';

function fakeWindow(minimized = false, destroyed = false) {
  const restore = vi.fn();
  const show = vi.fn();
  const focus = vi.fn();
  const window: FocusableWindow = {
    isDestroyed: () => destroyed,
    isMinimized: () => minimized,
    restore: () => restore(),
    show: () => show(),
    focus: () => focus(),
  };
  return { window, restore, show, focus };
}

describe('focusWindow (Phase 6e item 6)', () => {
  it('shows and focuses the existing window', () => {
    const { window, restore, show, focus } = fakeWindow();
    focusWindow(window);
    expect(show).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(restore).not.toHaveBeenCalled();
  });

  it('restores a minimized window first', () => {
    const { window, restore, show, focus } = fakeWindow(true);
    focusWindow(window);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('ignores a destroyed or missing window', () => {
    const { window, show, focus } = fakeWindow(false, true);
    focusWindow(window);
    focusWindow(null);
    expect(show).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });
});
