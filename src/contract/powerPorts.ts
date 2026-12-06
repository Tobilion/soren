// Phase 10c — port manager contracts.
//
// Listing uses `netstat -ano` + `tasklist`; no admin rights. Killing is a
// two-step flow: inspect (name/PID/path) then kill with a PID-reuse re-check.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const PORTS_LIST = 'power:ports:list';
export const PORTS_INSPECT = 'power:ports:inspect';
export const PORTS_KILL = 'power:ports:kill';

export const PortEntrySchema = z.object({
  protocol: z.enum(['TCP', 'UDP']),
  localAddress: z.string().min(1),
  port: z.number().int().min(0).max(65535),
  state: z.string().min(1),
  pid: z.number().int().nonnegative(),
  processName: z.string(),
});
export type PortEntry = z.infer<typeof PortEntrySchema>;

export const PortProcessSchema = z.object({
  pid: z.number().int().nonnegative(),
  name: z.string().min(1),
  path: z.string().nullable(),
  protected: z.boolean(),
  protectedReason: z.string().optional(),
});
export type PortProcess = z.infer<typeof PortProcessSchema>;

export const PortsListResponseSchema = z.union([
  z.object({
    ok: z.literal(true),
    ports: z.array(PortEntrySchema).max(2000),
    capturedAt: z.number().int().nonnegative(),
  }),
  z.object({ ok: z.literal(false), message: z.string().min(1) }),
]);
export type PortsListResponse = z.infer<typeof PortsListResponseSchema>;

export const PortInspectResponseSchema = z.union([
  z.object({ ok: z.literal(true), process: PortProcessSchema }),
  z.object({ ok: z.literal(false), message: z.string().min(1) }),
]);
export type PortInspectResponse = z.infer<typeof PortInspectResponseSchema>;

export const PortKillResponseSchema = z.union([
  z.object({ ok: z.literal(true), pid: z.number().int().nonnegative() }),
  z.object({
    ok: z.literal(false),
    code: z.enum(['PROTECTED', 'PID_REUSED', 'NOT_FOUND', 'FAILED']),
    message: z.string().min(1),
  }),
]);
export type PortKillResponse = z.infer<typeof PortKillResponseSchema>;

declareChannel(PORTS_LIST, z.object({}), {
  response: PortsListResponseSchema,
  permissions: ['process.spawn'],
  purpose: 'List listening TCP/UDP ports and their owning PIDs (netstat + tasklist).',
});

declareChannel(PORTS_INSPECT, z.object({ pid: z.number().int().nonnegative() }), {
  response: PortInspectResponseSchema,
  permissions: ['process.spawn'],
  purpose: 'Read the process name, path and protected status before a kill.',
});

declareChannel(
  PORTS_KILL,
  z.object({
    pid: z.number().int().nonnegative(),
    expectedName: z.string().min(1),
    expectedPath: z.string().nullable().optional(),
  }),
  {
    response: PortKillResponseSchema,
    permissions: ['process.spawn'],
    purpose: 'Kill one port owner after re-verifying its name/path to defeat PID reuse.',
  },
);
