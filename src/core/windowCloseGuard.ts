type CloseGuardFn = () => boolean;
type FlushHookFn = () => Promise<boolean> | void;

const closeGuards = new Map<string, CloseGuardFn>();
const flushHooks = new Set<FlushHookFn>();

export function registerWindowCloseGuard(windowId: string, guard: CloseGuardFn): () => void {
  closeGuards.set(windowId, guard);
  return () => {
    if (closeGuards.get(windowId) === guard) {
      closeGuards.delete(windowId);
    }
  };
}

export function canCloseWindow(windowId: string): boolean {
  const guard = closeGuards.get(windowId);
  return guard ? guard() : true;
}

export function registerFlushHook(hook: FlushHookFn): () => void {
  flushHooks.add(hook);
  return () => {
    flushHooks.delete(hook);
  };
}

export async function flushPendingAppSaves(): Promise<void> {
  await Promise.allSettled(Array.from(flushHooks).map((fn) => fn()));
}
