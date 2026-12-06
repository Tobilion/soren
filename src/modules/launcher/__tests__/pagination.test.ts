// Phase 10e — the launcher shows at most four folder cards per page.

import { describe, expect, it } from 'vitest';
import {
  LAUNCHER_PAGE_SIZE,
  clampLauncherPage,
  launcherPageCount,
  launcherPageSlice,
} from '../pagination';

const PROJECTS = Array.from({ length: 9 }, (_, index) => `project-${index + 1}`);

describe('launcher pagination', () => {
  it('uses pages of four cards', () => {
    expect(LAUNCHER_PAGE_SIZE).toBe(4);
    expect(launcherPageCount(0)).toBe(1);
    expect(launcherPageCount(4)).toBe(1);
    expect(launcherPageCount(5)).toBe(2);
    expect(launcherPageCount(9)).toBe(3);
  });

  it('returns at most four projects per page and clamps out-of-range pages', () => {
    expect(launcherPageSlice(PROJECTS, 0)).toEqual(['project-1', 'project-2', 'project-3', 'project-4']);
    expect(launcherPageSlice(PROJECTS, 1)).toEqual(['project-5', 'project-6', 'project-7', 'project-8']);
    expect(launcherPageSlice(PROJECTS, 2)).toEqual(['project-9']);
    expect(launcherPageSlice(PROJECTS, 99)).toEqual(['project-9']);
    expect(launcherPageSlice(PROJECTS, -3)).toEqual(['project-1', 'project-2', 'project-3', 'project-4']);
    expect(clampLauncherPage(99, 9)).toBe(2);
    expect(clampLauncherPage(-1, 9)).toBe(0);
  });
});
