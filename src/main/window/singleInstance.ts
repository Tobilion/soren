// Single-instance wiring (Phase 6e, item 6). Extracted from main.ts so the
// second-launch focus path can be exercised in tests with a fake app emitter.

export interface SingleInstanceApp {
  requestSingleInstanceLock(): boolean;
  on(event: 'second-instance', listener: () => void): void;
  quit(): void;
}

/** Returns true when this instance owns the lock and installed the focus handler. */
export function installSingleInstance(app: SingleInstanceApp, focus: () => void): boolean {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return false;
  }
  app.on('second-instance', focus);
  return true;
}
