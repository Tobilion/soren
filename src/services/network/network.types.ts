import type { NetworkPulseSample, NetworkPulseService, Result } from '@/contract';

export type NetworkRange = '24h' | '7d' | '30d';

export type SpeedTestPhase = 'idle' | 'latency' | 'download' | 'upload' | 'complete' | 'failed';

export interface SpeedTestProgress {
  phase: SpeedTestPhase;
  percent: number;
  currentMbps: number;
  latencyMs?: number;
}

export interface SpeedResult {
  id: string;
  timestamp: number;
  status: 'complete' | 'partial' | 'failed';
  downMbps: number | null;
  upMbps: number | null;
  latencyMs: number | null;
  jitterMs: number | null;
  lossPct: number | null;
  failedPhase?: 'latency' | 'download' | 'upload';
  errorMessage?: string;
}

export interface NetworkHistoryPoint {
  timestamp: number;
  downMbps: number;
  upMbps: number;
  latencyMs: number;
  lossPct: number;
  ok: boolean;
}

export interface NetworkUptimeDay {
  dateKey: string;
  uptimePct: number;
  outageCount: number;
  avgLatencyMs: number;
}

export interface NetworkHistorySnapshot {
  range: NetworkRange;
  points: NetworkHistoryPoint[];
  p50LatencyMs: number;
  p95LatencyMs: number;
  uptimeDays: NetworkUptimeDay[];
  usedDataGb: number;
}

export interface NetworkOutage {
  id: string;
  startMs: number;
  endMs: number | null;
  durationMs: number;
  cause: 'unknown';
  targetsFailed: string[];
}

export type NetworkLogKind = 'speedtest' | 'speedtest-partial' | 'speedtest-failed' | 'outage';

export type NetworkLogFilter = 'all' | 'tests' | 'failed' | 'outages';

export interface NetworkLogEntry {
  id: string;
  timestamp: number;
  kind: NetworkLogKind;
  title: string;
  detail: string;
  downMbps?: number | null;
  upMbps?: number | null;
  latencyMs?: number | null;
  lossPct?: number | null;
}

export interface NetworkSettings {
  probeIntervalSec: number;
  planDownMbps: number;
  planUpMbps: number;
  latencyWarnMs: number;
  lossWarnPct: number;
  monthlyDataCapGb: number;
}

export interface NetworkService extends NetworkPulseService {
  /** 7e: first-run Ookla consent, optional for mocks. */
  getConsent?(): Promise<Result<{ granted: boolean; at: number | null }>>;
  setConsent?(granted: boolean): Promise<Result<{ granted: boolean; at: number | null }>>;
  subscribePulse(onSample: (result: Result<NetworkPulseSample>) => void): () => void;
  getLatest(): Promise<Result<NetworkPulseSample>>;
  runSpeedTest(onProgress?: (progress: SpeedTestProgress) => void): Promise<Result<SpeedResult>>;
  getHistory(range: NetworkRange): Promise<Result<NetworkHistorySnapshot>>;
  getOutages(range: NetworkRange): Promise<Result<NetworkOutage[]>>;
  getLog(filter?: NetworkLogFilter): Promise<Result<NetworkLogEntry[]>>;
  getSettings(): Promise<Result<NetworkSettings>>;
  setSettings(patch: Partial<NetworkSettings>): Promise<Result<NetworkSettings>>;
  subscribeStateChange(onChange: () => void): () => void;
}
