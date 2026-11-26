// Service supervisor contract (Phase 6g).

import { z } from 'zod';
import { declareChannel } from './ipc';

export const ServiceStateSchema = z.enum([
  'starting',
  'ready',
  'degraded',
  'failed',
  'stopped',
]);
export type ServiceState = z.infer<typeof ServiceStateSchema>;

export const ServiceStatusSchema = z.object({
  id: z.string().min(1),
  state: ServiceStateSchema,
  since: z.number().int().nonnegative(),
  detail: z.string().optional(),
  retryable: z.boolean(),
});
export type ServiceStatus = z.infer<typeof ServiceStatusSchema>;

/** Engine service ids supervised in main (adapters land in Phases 7-9). */
export const SUPERVISED_SERVICE_IDS = ['console', 'netpulse', 'studyflash', 'storage'] as const;
export type SupervisedServiceId = (typeof SUPERVISED_SERVICE_IDS)[number];

export const SERVICES_STATUS_CHANNEL = 'services:status';
export const SERVICES_WATCH_CHANNEL = 'services:watch';
export const SERVICES_RETRY_CHANNEL = 'services:retry';

declareChannel(SERVICES_STATUS_CHANNEL, z.object({}), {
  response: z.array(ServiceStatusSchema),
  purpose: 'Get the current status of every supervised service.',
});
declareChannel(SERVICES_WATCH_CHANNEL, z.array(ServiceStatusSchema), {
  purpose: 'Main -> renderer: service status stream.',
});
declareChannel(SERVICES_RETRY_CHANNEL, z.object({ id: z.string().min(1) }), {
  response: z.object({ ok: z.literal(true) }),
  permissions: ['process.spawn'],
  purpose: 'Retry a failed service (restart its utility process).',
});

export type ServiceStatusEvent = ServiceStatus[];
