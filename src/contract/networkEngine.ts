// NetPulse engine IPC contract (Phase 7d). The renderer keeps using the existing
// NetworkService interface; only the implementation behind it changes.

import { z } from 'zod';
import { declareChannel } from './ipc';

export const NETWORK_LATEST = 'network:latest';
export const NETWORK_HISTORY = 'network:history';
export const NETWORK_OUTAGES = 'network:outages';
export const NETWORK_LOG = 'network:log';
export const NETWORK_SETTINGS_GET = 'network:settings:get';
export const NETWORK_SETTINGS_SET = 'network:settings:set';
export const NETWORK_SPEEDTEST = 'network:speedtest';
export const NETWORK_CONSENT_GET = 'network:consent:get';
export const NETWORK_CONSENT_SET = 'network:consent:set';
export const NETWORK_PULSE = 'network:pulse';
export const NETWORK_STATE = 'network:state';
export const NETWORK_PROGRESS = 'network:progress';

const range = z.enum(['24h', '7d', '30d']);
const filter = z.enum(['all', 'tests', 'failed', 'outages']);

declareChannel(NETWORK_LATEST, z.object({}), {
  response: z.unknown(),
  purpose: 'Latest real pulse sample from the NetPulse engine.',
});
declareChannel(NETWORK_HISTORY, z.object({ range }), {
  response: z.unknown(),
  purpose: 'History snapshot from NetPulse SQLite samples.',
});
declareChannel(NETWORK_OUTAGES, z.object({ range }), {
  response: z.unknown(),
  purpose: 'Persisted outages.',
});
declareChannel(NETWORK_LOG, z.object({ filter: filter.optional() }), {
  response: z.unknown(),
  purpose: 'Speed-test and outage log.',
});
declareChannel(NETWORK_SETTINGS_GET, z.object({}), {
  response: z.unknown(),
  purpose: 'Network engine settings.',
});
declareChannel(NETWORK_SETTINGS_SET, z.object({ patch: z.record(z.string(), z.unknown()) }), {
  response: z.unknown(),
  purpose: 'Update network engine settings.',
});
declareChannel(NETWORK_SPEEDTEST, z.object({}), {
  response: z.unknown(),
  purpose: 'Run a real speed test (explicit user click only) and persist the result.',
});
declareChannel(NETWORK_CONSENT_GET, z.object({}), {
  response: z.unknown(),
  purpose: 'Read first-run Ookla CLI consent.',
});
declareChannel(NETWORK_CONSENT_SET, z.object({ granted: z.boolean() }), {
  response: z.unknown(),
  purpose: 'Store first-run Ookla CLI consent.',
});
declareChannel(NETWORK_PULSE, z.unknown(), { purpose: 'Main -> renderer pulse stream.' });
declareChannel(NETWORK_STATE, z.unknown(), { purpose: 'Main -> renderer state-change stream.' });
declareChannel(NETWORK_PROGRESS, z.unknown(), { purpose: 'Main -> renderer speed-test progress.' });
