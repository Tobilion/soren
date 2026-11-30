// Phase 7d — the SAME UI-facing NetworkService contract exercised against the
// mock and the real IPC-backed implementation. The renderer/UI code is unchanged.

import { describe, expect, it } from 'vitest';
import { ok } from '@/contract';
import { MockStorageService } from '@/services/storage/storage.mock';
import { MockNetworkService } from '../network.mock';
import { RealNetworkService, type NetworkTransport } from '../network.real';
import type { NetworkService, NetworkSettings } from '../network.types';

const settings: NetworkSettings = {
  probeIntervalSec: 5,
  planDownMbps: 500,
  planUpMbps: 150,
  latencyWarnMs: 80,
  lossWarnPct: 1,
  monthlyDataCapGb: 1000,
};

const transport: NetworkTransport = {
  async invoke<T>(channel: string, input: unknown): Promise<T> {
    let value: unknown;
    if (channel === 'network:latest') {
      value = ok({ latencyMs: 18, downMbps: 42, status: 'active', timestamp: 1 });
    } else if (channel === 'network:history') {
      value = ok({
        range: (input as { range: string }).range,
        points: [], p50LatencyMs: 0, p95LatencyMs: 0, uptimeDays: [], usedDataGb: 0,
      });
    } else if (channel === 'network:outages' || channel === 'network:log') {
      value = ok([]);
    } else if (channel === 'network:settings:get') {
      value = ok(settings);
    } else if (channel === 'network:settings:set') {
      value = ok({ ...settings, ...(input as { patch: Partial<NetworkSettings> }).patch });
    } else if (channel === 'network:speedtest') {
      value = ok({
        id: 'speed-1', timestamp: 1, status: 'complete',
        downMbps: 50, upMbps: 20, latencyMs: 12, jitterMs: 2, lossPct: 0,
      });
    } else {
      throw new Error(`Unexpected channel ${channel}`);
    }
    return value as T;
  },
  on: () => () => undefined,
};

async function assertServiceContract(service: NetworkService): Promise<void> {
  expect((await service.getLatest()).ok).toBe(true);
  const history = await service.getHistory('24h');
  expect(history.ok && history.value.range).toBe('24h');
  expect((await service.getOutages('24h')).ok).toBe(true);
  expect((await service.getLog('all')).ok).toBe(true);
  expect((await service.getSettings()).ok).toBe(true);
  const updated = await service.setSettings({ probeIntervalSec: 7 });
  expect(updated.ok && updated.value.probeIntervalSec).toBe(7);
  expect((await service.runSpeedTest()).ok).toBe(true);
  const pulseUnsub = service.subscribePulse(() => undefined);
  expect(typeof pulseUnsub).toBe('function');
  pulseUnsub();
  const stateUnsub = service.subscribeStateChange(() => undefined);
  expect(typeof stateUnsub).toBe('function');
  stateUnsub();
}

describe('NetworkService UI contract (Phase 7d)', () => {
  it('passes unchanged with MockNetworkService', async () => {
    await assertServiceContract(new MockNetworkService(() => new MockStorageService()));
  }, 10_000);

  it('does not launch a speed test at construction or subscription time', () => {
    const invoked: string[] = [];
    const service = new RealNetworkService({
      invoke: async (channel) => {
        invoked.push(channel);
        return ok({}) as never;
      },
      on: () => () => undefined,
    });
    const unsubPulse = service.subscribePulse(() => undefined);
    const unsubState = service.subscribeStateChange(() => undefined);
    unsubPulse();
    unsubState();
    expect(invoked).toEqual([]);
  });

  it('passes unchanged with RealNetworkService', async () => {
    await assertServiceContract(new RealNetworkService(transport));
  }, 10_000);
});
