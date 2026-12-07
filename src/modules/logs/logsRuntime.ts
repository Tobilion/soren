// Phase 10d — App-level suspend signal for the log watcher.
//
// The window stays mounted while minimized, so the App lifecycle publishes a
// suspend flag here. The watcher effect stops its main-process watch (and every
// timer) while suspended and reloads the tail when the window is restored.

type Listener = (suspended: boolean) => void;

let suspended = false;
const listeners = new Set<Listener>();

export function setLogsSuspended(value: boolean): void {
  if (suspended === value) return;
  suspended = value;
  for (const listener of listeners) listener(suspended);
}

export function isLogsSuspended(): boolean {
  return suspended;
}

export function subscribeLogsSuspension(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
