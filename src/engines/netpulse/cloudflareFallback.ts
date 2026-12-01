// Phase 7 audit fix — port of NetPulse's Cloudflare fallback (cloudflare_source.py).
// It measures REAL throughput by timing actual byte transfers. The host lives in
// the engine config (never in the UI) and can be overridden for local testing.

import https from 'node:https';
import { performance } from 'node:perf_hooks';

export const FALLBACK_HOST = process.env.SOREN_FALLBACK_HOST || 'speed.cloudflare.com';
export const DEFAULT_DOWNLOAD_BYTES = 20_000_000;
export const DEFAULT_UPLOAD_BYTES = 2_000_000;
export const FALLBACK_TIMEOUT_MS = 120_000;
const RETRIES = 2;

export interface HttpsGetLike {
  (url: string, callback: (response: IncomingLike) => void): RequestLike;
}
export interface HttpsRequestLike {
  (options: Record<string, unknown>, callback: (response: IncomingLike) => void): RequestLike;
}
import type { IncomingMessage, ClientRequest } from 'node:http';

export type IncomingLike = Pick<IncomingMessage, 'on' | 'resume' | 'statusCode'>;
export type RequestLike = Pick<ClientRequest, 'on' | 'setTimeout' | 'end' | 'destroy'>;

export interface FallbackDeps {
  host?: string;
  getFn?: HttpsGetLike;
  requestFn?: HttpsRequestLike;
  downloadBytes?: number;
  uploadBytes?: number;
}

export interface FallbackResult {
  engine: string;
  downMbps: number;
  upMbps: number;
  latencyMs: number;
  bytesDown: number;
  bytesUp: number;
}

const mbps = (bytes: number, seconds: number): number =>
  seconds > 0 ? Math.round((bytes * 8) / seconds / 1_000_000 * 100) / 100 : 0;

export async function measureFallback(deps: FallbackDeps = {}): Promise<FallbackResult> {
  const host = deps.host ?? FALLBACK_HOST;
  const get = deps.getFn ?? (https.get as unknown as HttpsGetLike);
  const request = deps.requestFn ?? (https.request as unknown as HttpsRequestLike);
  const downTarget = deps.downloadBytes ?? DEFAULT_DOWNLOAD_BYTES;
  const upTarget = deps.uploadBytes ?? DEFAULT_UPLOAD_BYTES;

  const download = async (): Promise<{ mbps: number; bytes: number }> => {
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const started = performance.now();
      let total = 0;
      try {
        const value = await new Promise<number>((resolve, reject) => {
          const req = get(`https://${host}/__down?bytes=${downTarget}`, (response) => {
            response.on('data', (chunk) => {
              total += chunk.length;
              if (total >= downTarget) req.destroy();
            });
            response.on('end', () => resolve(total));
            response.on('error', reject);
          });
          req.setTimeout(FALLBACK_TIMEOUT_MS, () => {
            req.destroy();
            reject(new Error('download timeout'));
          });
          req.on('error', reject);
        });
        if (value > 0) return { mbps: mbps(value, (performance.now() - started) / 1_000), bytes: value };
        lastError = new Error('no data returned');
      } catch (error) {
        lastError = error as Error;
      }
    }
    throw new Error(`Cloudflare download failed: ${lastError?.message ?? 'unknown'}`);
  };

  const upload = async (): Promise<{ mbps: number; bytes: number }> => {
    const payload = Buffer.alloc(upTarget, 0);
    const started = performance.now();
    await new Promise<void>((resolve, reject) => {
      const req = request(
        { host, path: '/__up', method: 'POST', headers: { 'content-length': String(payload.length) } },
        (response) => {
          response.on('data', () => undefined);
          response.on('end', () => resolve());
          response.on('error', reject);
        },
      );
      req.setTimeout(FALLBACK_TIMEOUT_MS, () => {
        req.destroy();
        reject(new Error('upload timeout'));
      });
      req.on('error', reject);
      req.end(payload);
    });
    return { mbps: mbps(payload.length, (performance.now() - started) / 1_000), bytes: payload.length };
  };

  const [down, up] = await Promise.all([download(), upload()]);
  const latencyStarted = performance.now();
  await new Promise<void>((resolve, reject) => {
    const req = get(`https://${host}/__down?bytes=0`, (response) => {
      response.on('data', () => undefined);
      response.on('end', () => resolve());
      response.on('error', reject);
    });
    req.setTimeout(15_000, () => {
      req.destroy();
      reject(new Error('latency timeout'));
    });
    req.on('error', reject);
  });
  return {
    engine: `cloudflare-fallback (${host})`,
    downMbps: down.mbps,
    upMbps: up.mbps,
    latencyMs: Math.round((performance.now() - latencyStarted) * 100) / 100,
    bytesDown: down.bytes,
    bytesUp: up.bytes,
  };
}
