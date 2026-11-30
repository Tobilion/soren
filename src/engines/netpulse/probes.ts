// Phase 7b — real network probes. OS ping uses child_process.spawn with an
// argument array and shell:false (no shell interpolation, no admin needed).
// TCP/HTTPS checks are the fallback when ICMP is blocked.

import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import https from 'node:https';
import { parsePingOutput, type PingSample } from './osPing';

export interface ProbeResult {
  ok: boolean;
  latencyMs: number | null;
  via: 'icmp' | 'tcp' | 'https';
  detail?: string;
}

export interface PingRunOptions {
  platform?: NodeJS.Platform;
  spawnFn?: (command: string, args: string[], options: {
    shell: boolean;
    windowsHide: boolean;
    timeout: number;
  }) => ChildProcess;
  count?: number;
  timeoutMs?: number;
}

export function pingArgs(target: string, platform: NodeJS.Platform, count = 2): string[] {
  return platform === 'win32'
    ? ['-n', String(count), '-w', '1000', target]
    : ['-c', String(count), '-W', '1', target];
}

/** Runs the real OS ping command and parses its localized output. */
export function runOsPing(target: string, options: PingRunOptions = {}): Promise<PingSample | null> {
  const platform = options.platform ?? process.platform;
  const spawnFn = options.spawnFn ?? spawn;
  const args = pingArgs(target, platform, options.count ?? 2);

  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawnFn('ping', args, {
        shell: false,
        windowsHide: true,
        timeout: options.timeoutMs ?? 5_000,
      });
    } catch {
      resolve(null);
      return;
    }

    let stdout = '';
    child.stdout?.on('data', (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.on('error', () => resolve(null));
    child.on('close', () => resolve(parsePingOutput(stdout)));
  });
}

export interface SocketLike extends EventEmitter {
  setTimeout(ms: number): this;
  destroy(): void;
}

export interface ResponseLike extends EventEmitter {
  statusCode?: number;
  resume(): void;
}

export interface RequestLike extends EventEmitter {
  end(): void;
  destroy(): void;
}

export interface FallbackDeps {
  connectFn?: (options: { host: string; port: number }) => SocketLike;
  requestFn?: (
    options: { host: string; method: string; path: string; timeout: number },
    callback: (response: ResponseLike) => void,
  ) => RequestLike;
}

export function tcpProbe(
  host: string,
  port = 443,
  timeoutMs = 2_000,
  deps: FallbackDeps = {},
): Promise<ProbeResult> {
  const connect = deps.connectFn ?? (net.connect as unknown as NonNullable<FallbackDeps['connectFn']>);
  return new Promise((resolve) => {
    const started = Date.now();
    let settled = false;
    const finish = (result: ProbeResult): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const socket = connect({ host, port });
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish({ ok: true, latencyMs: Date.now() - started, via: 'tcp' }));
    socket.once('timeout', () => {
      socket.destroy();
      finish({ ok: false, latencyMs: null, via: 'tcp', detail: 'timeout' });
    });
    socket.once('error', (error: Error) => finish({ ok: false, latencyMs: null, via: 'tcp', detail: error.message }));
  });
}

export function httpsProbe(
  host: string,
  timeoutMs = 2_000,
  deps: FallbackDeps = {},
): Promise<ProbeResult> {
  const request = deps.requestFn ?? (https.request as unknown as NonNullable<FallbackDeps['requestFn']>);
  return new Promise((resolve) => {
    const started = Date.now();
    const req = request(
      { host, method: 'HEAD', path: '/', timeout: timeoutMs },
      (response) => {
        response.resume();
        resolve({
          ok: (response.statusCode ?? 0) < 500,
          latencyMs: Date.now() - started,
          via: 'https',
          detail: `HTTP ${response.statusCode}`,
        });
      },
    );
    req.once('timeout', () => {
      req.destroy();
      resolve({ ok: false, latencyMs: null, via: 'https', detail: 'timeout' });
    });
    req.once('error', (error: Error) =>
      resolve({ ok: false, latencyMs: null, via: 'https', detail: error.message }),
    );
    req.end();
  });
}

/** ICMP first; on no reply or 100% loss try TCP:443, then HTTPS HEAD. */
export async function probeWithFallback(
  target: string,
  options: PingRunOptions & FallbackDeps = {},
): Promise<{ ping: PingSample | null; fallback: ProbeResult }> {
  const ping = await runOsPing(target, options);
  if (ping && ping.lossPct < 100) return { ping, fallback: { ok: true, latencyMs: ping.averageMs, via: 'icmp' } };

  const tcp = await tcpProbe(target, 443, 2_000, options);
  if (tcp.ok) return { ping, fallback: tcp };
  const secure = await httpsProbe(target, 2_000, options);
  return { ping, fallback: secure.ok ? secure : tcp };
}

/** Test seam: a minimal child_process-like emitter. */
export function fakeChildProcess(): ChildProcess & { stdout: EventEmitter } {
  const child = new EventEmitter() as ChildProcess & { stdout: EventEmitter };
  (child as unknown as { stdout: EventEmitter }).stdout = new EventEmitter();
  return child;
}
