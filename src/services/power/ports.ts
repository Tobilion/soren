// Phase 10c — renderer client for the port manager.

import { err, ok, type Result } from '@/contract';
import {
  PORTS_INSPECT,
  PORTS_KILL,
  PORTS_LIST,
  type PortEntry,
  type PortInspectResponse,
  type PortKillResponse,
  type PortProcess,
  type PortsListResponse,
} from '@/contract/powerPorts';
import { powerInvoke } from './client';

export interface PortKillError {
  code: 'PROTECTED' | 'PID_REUSED' | 'NOT_FOUND' | 'FAILED';
  message: string;
  retryable: boolean;
}

export async function listListeningPorts(): Promise<Result<{ ports: PortEntry[]; capturedAt: number }>> {
  const result = await powerInvoke<PortsListResponse>(PORTS_LIST, {});
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok({ ports: result.value.ports, capturedAt: result.value.capturedAt });
}

export async function inspectPortProcess(pid: number): Promise<Result<PortProcess>> {
  const result = await powerInvoke<PortInspectResponse>(PORTS_INSPECT, { pid });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'NOT_FOUND', message: result.value.message, retryable: true });
  }
  return ok(result.value.process);
}

export async function killPortProcess(
  pid: number,
  expectedName: string,
  expectedPath: string | null,
): Promise<Result<number, PortKillError>> {
  const result = await powerInvoke<PortKillResponse>(PORTS_KILL, {
    pid,
    expectedName,
    expectedPath,
  });
  if (!result.ok) {
    return err({ code: 'FAILED', message: result.error.message, retryable: result.error.retryable });
  }
  if (!result.value.ok) {
    return err({ code: result.value.code, message: result.value.message, retryable: true });
  }
  return ok(result.value.pid);
}
