// Phase 10b — renderer client for the secret scanner.
// Responses contain masked findings only.

import { err, ok, type Result } from '@/contract';
import {
  SECRETS_ACCEPT,
  SECRETS_HOOK,
  SECRETS_RESET,
  SECRETS_SCAN,
  type SecretScanResponse,
  type SecretScanResult,
} from '@/contract/powerSecrets';
import { powerInvoke } from './client';

export async function scanProjectSecrets(projectId: string): Promise<Result<SecretScanResult>> {
  const result = await powerInvoke<SecretScanResponse>(SECRETS_SCAN, { projectId });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: result.value.message, retryable: true });
  }
  return ok(result.value.scan);
}

export async function acceptSecretFinding(
  projectId: string,
  findingId: string,
): Promise<Result<number>> {
  const result = await powerInvoke<{ ok: boolean; acceptedCount: number }>(SECRETS_ACCEPT, {
    projectId,
    findingId,
  });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: 'Could not save the baseline.', retryable: true });
  }
  return ok(result.value.acceptedCount);
}

export async function resetSecretBaseline(projectId: string): Promise<Result<number>> {
  const result = await powerInvoke<{ ok: boolean; acceptedCount: number }>(SECRETS_RESET, {
    projectId,
  });
  if (!result.ok) return result;
  if (!result.value.ok) {
    return err({ code: 'UNKNOWN', message: 'Could not reset the baseline.', retryable: true });
  }
  return ok(result.value.acceptedCount);
}

export async function generateSecretHook(): Promise<Result<string>> {
  const result = await powerInvoke<{ hook: string }>(SECRETS_HOOK, {});
  if (!result.ok) return result;
  return ok(result.value.hook);
}
