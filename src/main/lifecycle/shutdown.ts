// Process lifecycle coordinator (Phase 6e, item 6).
//
// A single idempotent shutdown path for tray Quit, Windows session end and the normal
// before-quit/will-quit sequence. Child processes are tracked here so the service
// supervisor added in Phase 6g can register its child without duplicating teardown.

import { logMainEvent } from '../crash/crashLogging';

interface Killable {
  kill(): void;
}

interface Stoppable {
  stop(): void;
}

export interface LifecycleCoordinator {
  trackChild(child: Killable): () => void;
  registerStoppable(target: Stoppable): () => void;
  shutdown(): void;
  readonly isShutdown: boolean;
  childCount(): number;
}

export function createLifecycleCoordinator(): LifecycleCoordinator {
  const children = new Set<Killable>();
  const stoppables = new Set<Stoppable>();
  let done = false;

  return {
    trackChild(child) {
      children.add(child);
      return () => children.delete(child);
    },
    registerStoppable(target) {
      stoppables.add(target);
      return () => stoppables.delete(target);
    },
    shutdown() {
      if (done) return;
      done = true;

      // Kill spawned processes first; they must not outlive the supervisor.
      for (const child of children) {
        try {
          child.kill();
        } catch (error) {
          logMainEvent(`Failed to stop child process: ${(error as Error).message}`);
        }
      }
      children.clear();

      for (const target of [...stoppables].reverse()) {
        try {
          target.stop();
        } catch (error) {
          logMainEvent(`Failed to stop lifecycle target: ${(error as Error).message}`);
        }
      }
      stoppables.clear();
    },
    get isShutdown() {
      return done;
    },
    childCount: () => children.size,
  };
}
