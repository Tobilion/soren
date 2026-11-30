// Phase 7d — real NetworkService implementation. The UI keeps using the exact
// same interface; only the transport behind it changes.

import {
  NETWORK_CONSENT_GET, NETWORK_CONSENT_SET,
  NETWORK_HISTORY, NETWORK_LATEST, NETWORK_LOG, NETWORK_OUTAGES,
  NETWORK_PROGRESS, NETWORK_PULSE, NETWORK_SETTINGS_GET, NETWORK_SETTINGS_SET,
  NETWORK_SPEEDTEST, NETWORK_STATE,
} from '@/contract/networkEngine';
import type { NetworkPulseSample, Result } from '@/contract';
import type {
  NetworkHistorySnapshot, NetworkLogEntry, NetworkLogFilter, NetworkOutage,
  NetworkRange, NetworkService, NetworkSettings, SpeedResult, SpeedTestProgress,
} from './network.types';

export interface NetworkTransport {
  invoke<T>(channel: string, input: unknown): Promise<T>;
  on<T>(channel: string, callback: (payload: T) => void): () => void;
}

export class RealNetworkService implements NetworkService {
  constructor(private readonly transport: NetworkTransport) {}

  getConsent(): Promise<Result<{ granted: boolean; at: number | null }>> {
    return this.transport.invoke(NETWORK_CONSENT_GET, {});
  }

  setConsent(granted: boolean): Promise<Result<{ granted: boolean; at: number | null }>> {
    return this.transport.invoke(NETWORK_CONSENT_SET, { granted });
  }

  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void {
    return this.transport.on<Result<NetworkPulseSample>>(NETWORK_PULSE, onSample);
  }

  async getLatest(): Promise<Result<NetworkPulseSample>> {
    return this.transport.invoke<Result<NetworkPulseSample>>(NETWORK_LATEST, {});
  }

  async runSpeedTest(onProgress?: (progress: SpeedTestProgress) => void): Promise<Result<SpeedResult>> {
    const unsubscribe = onProgress
      ? this.transport.on<SpeedTestProgress>(NETWORK_PROGRESS, onProgress)
      : () => undefined;
    try {
      return await this.transport.invoke<Result<SpeedResult>>(NETWORK_SPEEDTEST, {});
    } finally {
      unsubscribe();
    }
  }

  async getHistory(range: NetworkRange): Promise<Result<NetworkHistorySnapshot>> {
    return this.transport.invoke<Result<NetworkHistorySnapshot>>(NETWORK_HISTORY, { range });
  }

  async getOutages(range: NetworkRange): Promise<Result<NetworkOutage[]>> {
    return this.transport.invoke<Result<NetworkOutage[]>>(NETWORK_OUTAGES, { range });
  }

  async getLog(filter: NetworkLogFilter = 'all'): Promise<Result<NetworkLogEntry[]>> {
    return this.transport.invoke<Result<NetworkLogEntry[]>>(NETWORK_LOG, { filter });
  }

  async getSettings(): Promise<Result<NetworkSettings>> {
    return this.transport.invoke<Result<NetworkSettings>>(NETWORK_SETTINGS_GET, {});
  }

  async setSettings(patch: Partial<NetworkSettings>): Promise<Result<NetworkSettings>> {
    return this.transport.invoke<Result<NetworkSettings>>(NETWORK_SETTINGS_SET, { patch });
  }

  subscribeStateChange(onChange: () => void): () => void {
    return this.transport.on(NETWORK_STATE, () => onChange());
  }
}
