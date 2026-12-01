// Ported Cloudflare fallback throughput measurement — characterization test
// with injected HTTPS seams (no external traffic in the unit suite).

import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import {
  measureFallback, type HttpsGetLike, type HttpsRequestLike, type IncomingLike, type RequestLike,
} from '../cloudflareFallback';

interface FakeRequest extends EventEmitter {
  setTimeout: ReturnType<typeof vi.fn>;
  end: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  body?: Buffer;
}

function fakeRequest(): FakeRequest {
  const req = new EventEmitter() as FakeRequest;
  req.setTimeout = vi.fn(() => req);
  req.end = vi.fn((body?: Buffer) => {
    req.body = body;
  });
  req.destroy = vi.fn();
  return req;
}

interface FakeResponse extends EventEmitter {
  resume: ReturnType<typeof vi.fn>;
  statusCode?: number;
}

describe('Cloudflare fallback throughput (Phase 7 audit)', () => {
  it('times real byte transfers for download, upload and latency', async () => {
    const gets: string[] = [];
    const getFn: HttpsGetLike = ((url: string, callback: (response: IncomingLike) => void) => {
      gets.push(url);
      const response = new EventEmitter() as FakeResponse;
      response.resume = vi.fn();
      callback(response as unknown as IncomingLike);
      setTimeout(() => {
        if (url.includes('bytes=0')) {
          response.emit('data', Buffer.alloc(0));
          response.emit('end');
        } else {
          response.emit('data', Buffer.alloc(1_000));
          response.emit('end');
        }
      }, 1);
      return fakeRequest() as unknown as RequestLike;
    }) as HttpsGetLike;

    const uploads: FakeRequest[] = [];
    const requestFn: HttpsRequestLike = ((_options: Record<string, unknown>, callback: (response: IncomingLike) => void) => {
      const req = fakeRequest();
      uploads.push(req);
      const response = new EventEmitter() as FakeResponse;
      response.resume = vi.fn();
      callback(response as unknown as IncomingLike);
      setTimeout(() => response.emit('end'), 1);
      return req as unknown as RequestLike;
    }) as HttpsRequestLike;

    const result = await measureFallback({
      host: 'speed.example.test',
      getFn,
      requestFn,
      downloadBytes: 1_000,
      uploadBytes: 500,
    });

    expect(gets.some((url) => url.includes('/__down?bytes=1000'))).toBe(true);
    expect(gets.some((url) => url.includes('/__down?bytes=0'))).toBe(true);
    expect(uploads[0]?.body?.length).toBe(500);
    expect(result.engine).toContain('speed.example.test');
    expect(result.bytesDown).toBe(1_000);
    expect(result.bytesUp).toBe(500);
    expect(result.downMbps).toBeGreaterThan(0);
    expect(result.upMbps).toBeGreaterThan(0);
  });
});
