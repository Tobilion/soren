// Phase 7a — characterization tests ported from netpulse/ookla_parse.py.

import { describe, expect, it } from 'vitest';
import {
  bandwidthToMbps,
  labelsFromTestStart,
  maskIp,
  ooklaProgressEvent,
  parseOoklaLine,
  resultToFinal,
} from '../speedtestJsonl';

const samples = [
  '',
  'not json',
  '{"noType":true}',
  '{"type":"ping","ping":{"latency":18.4,"jitter":2.1}}',
  '{"type":"download","download":{"bandwidth":1250000,"latency":{"iqm":31.5}}}',
  '{"type":"upload","upload":{"bandwidth":500000,"latency":{"iqm":42}}}',
  '{"type":"result"}',
  '{"type":"log","log":"ignored"}',
];

describe('Ookla ping parser (Phase 7a)', () => {
  it('parses eight representative JSONL lines without throwing', () => {
    const parsed = samples.map((line) => parseOoklaLine(line));
    expect(parsed.map((event) => event?.type ?? null)).toEqual([
      null, null, null, 'ping', 'download', 'upload', 'result', 'log',
    ]);
  });

  it('converts bytes/sec to Mbps with three decimals', () => {
    expect(bandwidthToMbps(1_250_000)).toBe(10);
    expect(bandwidthToMbps(333_333)).toBe(2.667);
    expect(bandwidthToMbps(null)).toBeNull();
  });

  it('emits a ping progress event with latency and jitter', () => {
    expect(ooklaProgressEvent({ type: 'ping', ping: { latency: 18.4, jitter: 2.1 } })).toEqual({
      phase: 'ping',
      ping_ms: 18.4,
      jitter_ms: 2.1,
    });
  });

  it('emits download/upload events with loaded latency (latency.iqm)', () => {
    expect(
      ooklaProgressEvent({ type: 'download', download: { bandwidth: 1_250_000, latency: { iqm: 31.5 } } }),
    ).toEqual({ phase: 'download', download_mbps: 10, upload_mbps: null, loaded_latency_ms: 31.5 });
    expect(
      ooklaProgressEvent({ type: 'upload', upload: { bandwidth: 500_000, latency: { iqm: 42 } } }),
    ).toEqual({ phase: 'upload', download_mbps: null, upload_mbps: 4, loaded_latency_ms: 42 });
    expect(ooklaProgressEvent({ type: 'result' })).toBeNull();
  });

  it('masks the last IP octet in client labels', () => {
    expect(maskIp('MTN — 197.210.12.44')).toBe('MTN — 197.210.12.***');
    const labels = labelsFromTestStart({
      isp: 'MTN',
      interface: { externalIp: '197.210.12.44' },
      server: { name: 'Melbicom', location: 'Lagos', country: 'Nigeria' },
    });
    expect(labels).toEqual({
      client: 'MTN — 197.210.12.***',
      server: 'Melbicom (Lagos, Nigeria)',
    });
  });

  it('builds the final result and derives missing labels from the result event', () => {
    const final = resultToFinal(
      {
        type: 'result',
        download: { bandwidth: 1_250_000 },
        upload: { bandwidth: 500_000 },
        ping: { latency: 18.4, jitter: 2.1 },
        isp: 'MTN',
        interface: { externalIp: '197.210.12.44' },
        server: { name: 'Melbicom', location: 'Lagos', country: 'Nigeria' },
      },
      null,
      null,
      'ookla',
    );
    expect(final).toEqual({
      download_mbps: 10,
      upload_mbps: 4,
      client: 'MTN — 197.210.12.***',
      server: 'Melbicom (Lagos, Nigeria)',
      engine: 'ookla',
      ping_ms: 18.4,
      jitter_ms: 2.1,
    });
  });
});
