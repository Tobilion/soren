// Phase 10 — shared renderer-side IPC helper for the power tools.
//
// Power tools need the Electron main process. In a browser preview they report
// an honest OFFLINE error instead of pretending a scan or kill happened.

import { err, ok, type Result, type ServiceError } from '@/contract';

export function hasPowerBridge(): boolean {
  return typeof window !== 'undefined' && 'soren' in window;
}

function toServiceError(error: unknown): ServiceError {
  return {
    code: 'UNKNOWN',
    message: error instanceof Error ? error.message : String(error),
    retryable: true,
  };
}

export async function powerInvoke<T>(channel: string, input: unknown): Promise<Result<T>> {
  if (!hasPowerBridge()) {
    return err({
      code: 'OFFLINE',
      message: 'This tool requires the Soren desktop app.',
      retryable: false,
    });
  }
  try {
    return ok(await window.soren.invoke<T>(channel, input));
  } catch (error) {
    return err(toServiceError(error));
  }
}
