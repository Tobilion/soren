// Phase 10b — secret scanner contracts.
//
// The renderer receives only masked findings. Raw matched values never cross
// this boundary and are never logged; the engine keeps them in memory only long
// enough to build a fingerprint and a mask.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const SECRETS_SCAN = 'power:secrets:scan';
export const SECRETS_ACCEPT = 'power:secrets:accept';
export const SECRETS_RESET = 'power:secrets:reset';
export const SECRETS_HOOK = 'power:secrets:hook';

export const SecretSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type SecretSeverity = z.infer<typeof SecretSeveritySchema>;

export const SecretFindingSchema = z.object({
  id: z.string().min(1),
  ruleId: z.string().min(1),
  title: z.string().min(1),
  file: z.string().min(1),
  line: z.number().int().positive(),
  column: z.number().int().positive(),
  masked: z.string().min(1),
  severity: SecretSeveritySchema,
  source: z.enum(['pattern', 'entropy']),
  entropy: z.number().nonnegative().optional(),
  accepted: z.boolean(),
});
export type SecretFinding = z.infer<typeof SecretFindingSchema>;

export const SecretScanResultSchema = z.object({
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  scannedAt: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
  filesScanned: z.number().int().nonnegative(),
  filesSkipped: z.number().int().nonnegative(),
  bytesScanned: z.number().int().nonnegative(),
  truncated: z.boolean(),
  findings: z.array(SecretFindingSchema).max(2000),
  acceptedCount: z.number().int().nonnegative(),
});
export type SecretScanResult = z.infer<typeof SecretScanResultSchema>;

export const SecretScanResponseSchema = z.union([
  z.object({ ok: z.literal(true), scan: SecretScanResultSchema }),
  z.object({ ok: z.literal(false), message: z.string().min(1) }),
]);
export type SecretScanResponse = z.infer<typeof SecretScanResponseSchema>;

declareChannel(SECRETS_SCAN, z.object({ projectId: z.string().min(1) }), {
  response: SecretScanResponseSchema,
  permissions: ['fs.read'],
  purpose: 'Scan one registered project for secrets; returns masked findings only.',
});

declareChannel(
  SECRETS_ACCEPT,
  z.object({ projectId: z.string().min(1), findingId: z.string().min(1) }),
  {
    response: z.object({ ok: z.boolean(), acceptedCount: z.number().int().nonnegative() }),
    permissions: ['fs.write'],
    purpose: 'Accept one finding into the project baseline (fingerprint only).',
  },
);

declareChannel(SECRETS_RESET, z.object({ projectId: z.string().min(1) }), {
  response: z.object({ ok: z.boolean(), acceptedCount: z.number().int().nonnegative() }),
  permissions: ['fs.write'],
  purpose: 'Clear the accepted-findings baseline for one project.',
});

declareChannel(SECRETS_HOOK, z.object({}), {
  response: z.object({ hook: z.string().min(1) }),
  purpose: 'Generate (never install) an optional pre-push hook that scans staged files.',
});
