import { WorkspaceSnapshotSchema, type WindowState, type WorkspaceSnapshot } from '@/contract';
import { getApp } from '@/core/registry';
import { pushToast } from '@/ui/primitives';
import {
  createDefaultLayout,
  normalizeZOrder,
  type CanvasMetrics,
} from './layoutMath';
import {
  computeCreateWorkspaceState,
  computeDeleteWorkspaceState,
} from './workspaceActions';
import {
  createSeedWorkspaces,
  resolveSafeFocusedWindowId,
  sanitizeWorkspaceWindows,
  upsertWorkspaceSnapshot,
} from './workspacePersistence';

export interface WorkspaceMutationInput {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  focusedWindowId: string | null;
  canvas: CanvasMetrics;
}

export function performCreateWorkspace(
  state: WorkspaceMutationInput,
  name: string,
): {
  snapshot: WorkspaceSnapshot;
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windows: WindowState[];
  focusedWindowId: string | null;
} {
  const created = computeCreateWorkspaceState({
    workspaces: state.workspaces,
    activeWorkspaceId: state.activeWorkspaceId,
    windows: state.windows,
    focusedWindowId: state.focusedWindowId,
    name,
  });
  return {
    snapshot: created.snapshot,
    workspaces: created.workspaces,
    activeWorkspaceId: created.snapshot.id,
    windows: created.windows,
    focusedWindowId: created.focusedWindowId,
  };
}

export function performDeleteWorkspace(
  state: WorkspaceMutationInput,
  targetId: string,
): {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId?: string;
  windows?: WindowState[];
  focusedWindowId?: string | null;
} | null {
  return computeDeleteWorkspaceState({
    workspaces: state.workspaces,
    activeWorkspaceId: state.activeWorkspaceId,
    targetId,
    canvas: state.canvas,
  });
}

export function performRestoreWorkspaceSnapshot(
  state: WorkspaceMutationInput,
  rawSnapshot: unknown,
): {
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  windows: WindowState[];
  focusedWindowId: string | null;
} | null {
  const parsed = WorkspaceSnapshotSchema.safeParse(rawSnapshot);
  if (!parsed.success) {
    pushToast({
      title: 'Invalid workspace snapshot',
      description: 'Ignored corrupt workspace payload safely.',
      tone: 'warn',
    });
    return null;
  }
  const restored = sanitizeWorkspaceWindows(
    parsed.data.windows,
    parsed.data.id,
    state.canvas,
    parsed.data.focusedWindowId ?? null,
    true,
  );
  const safeFocusedId = resolveSafeFocusedWindowId(restored, parsed.data.focusedWindowId);
  const workspaces = upsertWorkspaceSnapshot(state.workspaces, parsed.data, restored);
  return {
    workspaces,
    activeWorkspaceId: parsed.data.id,
    windows: restored,
    focusedWindowId: safeFocusedId,
  };
}

export function performResetLayout(state: WorkspaceMutationInput): {
  windows: WindowState[];
  workspaces: WorkspaceSnapshot[];
  activeWorkspaceId: string;
  focusedWindowId: string | null;
} {
  for (const win of state.windows) {
    getApp(win.appId)?.lifecycle.onDispose();
  }
  const fresh = createDefaultLayout(state.canvas);
  return {
    windows: normalizeZOrder(fresh.windows, fresh.focusedWindowId),
    workspaces: createSeedWorkspaces(state.canvas),
    activeWorkspaceId: fresh.activeWorkspaceId,
    focusedWindowId: fresh.focusedWindowId,
  };
}
