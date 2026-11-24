import type { ConsoleRunHandle } from '@/services/console/console.types';

let activeRunHandle: ConsoleRunHandle | null = null;

export function setActiveConsoleRun(handle: ConsoleRunHandle | null): void {
  activeRunHandle = handle;
}

export function suspendConsoleModule(): void {
  if (activeRunHandle) {
    activeRunHandle.cancel();
    activeRunHandle = null;
  }
}
