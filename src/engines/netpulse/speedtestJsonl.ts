// Phase 7a — pure Speedtest JSONL ping/throughput parsing, ported from
// `netpulse/ookla_parse.py` (parity matrix: docs/audit/netpulse-PARITY.md).
// No I/O, no process spawning: this module is intentionally pure.

export interface OoklaProgressEvent {
  phase: 'ping' | 'download' | 'upload';
  ping_ms?: number | null;
  jitter_ms?: number | null;
  loaded_latency_ms?: number | null;
  download_mbps?: number | null;
  upload_mbps?: number | null;
}

export interface OoklaFinalResult {
  download_mbps: number | null;
  upload_mbps: number | null;
  client: string;
  server: string;
  engine: string;
  ping_ms: number | null;
  jitter_ms: number | null;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseOoklaLine(line: string | null | undefined): JsonObject | null {
  const trimmed = (line ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isObject(parsed) && typeof parsed.type === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

/** Ookla reports bandwidth in bytes/sec. */
export function bandwidthToMbps(bandwidth: number | null | undefined): number | null {
  if (bandwidth === null || bandwidth === undefined || !Number.isFinite(bandwidth)) return null;
  return Math.round((bandwidth * 8) / 1_000_000 * 1_000) / 1_000;
}

export function maskIp(text: string): string {
  return text.replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.)\d{1,3}\b/g, '$1***');
}

export function labelsFromTestStart(event: JsonObject): { client: string; server: string } {
  const iface = isObject(event.interface) ? event.interface : {};
  const server = isObject(event.server) ? event.server : {};
  const isp = typeof event.isp === 'string' && event.isp ? event.isp : 'Unknown ISP';
  const externalIp = typeof iface.externalIp === 'string' ? iface.externalIp : '?';
  return {
    client: maskIp(`${isp} — ${externalIp}`),
    server: `${server.name ?? 'Unknown host'} (${server.location ?? '?'}, ${server.country ?? '?'})`,
  };
}

/** Converts one Ookla JSONL progress event into the shared progress shape. */
export function ooklaProgressEvent(event: JsonObject): OoklaProgressEvent | null {
  const kind = event.type;
  if (kind === 'ping') {
    const ping = isObject(event.ping) ? event.ping : {};
    return {
      phase: 'ping',
      ping_ms: (ping.latency as number | undefined) ?? null,
      jitter_ms: (ping.jitter as number | undefined) ?? null,
    };
  }
  if (kind === 'download' || kind === 'upload') {
    const payload = isObject(event[kind]) ? (event[kind] as JsonObject) : {};
    const latency = isObject(payload.latency) ? payload.latency : {};
    const mbps = bandwidthToMbps(payload.bandwidth as number | undefined);
    return kind === 'download'
      ? { phase: 'download', download_mbps: mbps, upload_mbps: null, loaded_latency_ms: (latency.iqm as number | undefined) ?? null }
      : { phase: 'upload', download_mbps: null, upload_mbps: mbps, loaded_latency_ms: (latency.iqm as number | undefined) ?? null };
  }
  return null;
}

const round2 = (value: number | null): number | null =>
  value === null ? null : Math.round(value * 100) / 100;

export function resultToFinal(
  event: JsonObject,
  clientLabel: string | null,
  serverLabel: string | null,
  engineName: string,
): OoklaFinalResult {
  const download = isObject(event.download) ? event.download : {};
  const upload = isObject(event.upload) ? event.upload : {};
  const ping = isObject(event.ping) ? event.ping : {};
  let client = clientLabel;
  let server = serverLabel;
  if (!client || !server) {
    const derived = labelsFromTestStart({
      isp: event.isp,
      interface: event.interface,
      server: event.server,
    });
    client = client ?? derived.client;
    server = server ?? derived.server;
  }
  return {
    download_mbps: round2(bandwidthToMbps(download.bandwidth as number | undefined)),
    upload_mbps: round2(bandwidthToMbps(upload.bandwidth as number | undefined)),
    client,
    server,
    engine: engineName,
    ping_ms: (ping.latency as number | undefined) ?? null,
    jitter_ms: (ping.jitter as number | undefined) ?? null,
  };
}
