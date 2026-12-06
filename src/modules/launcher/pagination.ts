// Phase 10e — launcher pagination.
//
// The launcher reuses the glass folder card, which shows at most four files.
// Projects are paged in groups of four across the card grid.

export const LAUNCHER_PAGE_SIZE = 4;

export function launcherPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / LAUNCHER_PAGE_SIZE));
}

export function clampLauncherPage(page: number, total: number): number {
  return Math.min(Math.max(page, 0), launcherPageCount(total) - 1);
}

export function launcherPageSlice<T>(items: readonly T[], page: number): T[] {
  const safePage = clampLauncherPage(page, items.length);
  const start = safePage * LAUNCHER_PAGE_SIZE;
  return items.slice(start, start + LAUNCHER_PAGE_SIZE);
}
