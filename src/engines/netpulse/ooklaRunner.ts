// Phase 7e — Speedtest CLI (Ookla) runner with explicit consent gating and a
// NetPulse fallback. The CLI is user-installed only; it is never bundled.
// Nothing here runs at import time — only an explicit UI click calls runEngine.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { err, ok, type Result } from '@/contract/result';
import {
  ooklaProgressEvent, parseOoklaLine, resultToFinal, type OoklaProgressEvent,
} from './speedtestJsonl';
import { measureFallback } from './cloudflareFallback';
import type { SpeedResult, SpeedTestProgress } from '@/services/network/network.types';

export const OOKLA_STALL_MS = 30_000;
export const OOKLA_MAX_MS = 150_000;

export interface OoklaConsentResult {
  granted: boolean;
  at: number | null;
}

export interface EngineOptions {
  consent: OoklaConsentResult;
  binaryPath?: string | null;
  onProgress?: (progress: SpeedTestProgress) => void;
  spawnFn?: (
    command: string, args: string[], options: { shell: false; windowsHide: boolean; stdio: Array<'ignore' | 'pipe'> },
  ) => ChildProcess;
  killTree?: (pid: number) => void;
  probeFn?: () => Promise<{ pingMs: number | null; lossPct: number | null; via: string }>;
  fallbackFn?: () => Promise<{ engine: string; downMbps: number; upMbps: number; latencyMs: number }>;
  now?: () => number;
  stallMs?: number;
  maxMs?: number;
}

/** Auto-detect a user-installed Ookla CLI (explicit setting wins). Never bundled. */
export function findOoklaBinary(): string | null {
  const configured = process.env.SOREN_OOKLA_PATH;
  if (configured && fs.existsSync(configured)) return configured;
  const executable = process.platform === 'win32' ? 'speedtest.exe' : 'speedtest';
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, executable);
    if (fs.existsSync(candidate)) return candidate;
  }
  const winget = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages')
    : null;
  if (winget && fs.existsSync(winget)) {
    const matches = fs.readdirSync(winget).filter((name) => /Ookla/i.test(name));
    for (const match of matches) {
      const candidate = path.join(winget, match, 'speedtest.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function killOoklaTree(pid: number, killTree?: (pid: number) => void): void {
  if (killTree) {
    killTree(pid);
    return;
  }
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { shell: false, stdio: 'ignore' });
  }
}

function progressFrom(event: OoklaProgressEvent): SpeedTestProgress {
  if (event.phase === 'ping') {
    return { phase: 'latency', percent: 15, currentMbps: 0, latencyMs: event.ping_ms ?? undefined };
  }
  if (event.phase === 'download') {
    return { phase: 'download', percent: 45, currentMbps: event.download_mbps ?? 0 };
  }
  return { phase: 'upload', percent: 75, currentMbps: event.upload_mbps ?? 0 };
}

async function runFallback(options: EngineOptions, reason: string): Promise<Result<SpeedResult>> {
  const measure = options.fallbackFn ?? (() => measureFallback());
  try {
    const result = await measure();
    options.onProgress?.({ phase: 'download', percent: 45, currentMbps: result.downMbps });
    options.onProgress?.({ phase: 'upload', percent: 75, currentMbps: result.upMbps });
    options.onProgress?.({ phase: 'complete', percent: 100, currentMbps: result.upMbps, latencyMs: result.latencyMs });
    const at = (options.now ?? Date.now)();
    return ok({
      id: `speed-${at}`,
      timestamp: at,
      status: 'complete',
      downMbps: result.downMbps,
      upMbps: result.upMbps,
      latencyMs: result.latencyMs,
      jitterMs: null,
      lossPct: 0,
      errorMessage: `${result.engine}: ${reason}`,
    });
  } catch (error) {
    // Last resort: latency-only probe, honestly labeled partial.
    const sample = options.probeFn
      ? await options.probeFn()
      : { pingMs: null, lossPct: null, via: 'unavailable' };
    options.onProgress?.({ phase: 'complete', percent: 100, currentMbps: 0 });
    const at = (options.now ?? Date.now)();
    return ok({
      id: `speed-${at}`,
      timestamp: at,
      status: 'partial',
      downMbps: null,
      upMbps: null,
      latencyMs: sample.pingMs,
      jitterMs: null,
      lossPct: sample.lossPct,
      errorMessage: `NetPulse fallback (${sample.via}): ${reason}; throughput measurement failed: ${(error as Error).message}`,
    });
  }
}

/** Entry point used only by the explicit "Run speed test" UI action. */
export async function runEngine(options: EngineOptions): Promise<Result<SpeedResult>> {
  if (!options.consent.granted) {
    return runFallback(options, 'Ookla consent not stored');
  }
  const binary = options.binaryPath === undefined ? findOoklaBinary() : options.binaryPath;
  if (!binary) return runFallback(options, 'Ookla CLI not installed');

  const spawnFn = options.spawnFn ?? ((command, args, spawnOptions) =>
    spawn(command, args, spawnOptions as Parameters<typeof spawn>[2]));
  // --accept-* flags are added ONLY when stored consent exists (checked above).
  const args = [
    '--format=jsonl', '--progress=yes', '--accept-license', '--accept-gdpr',
  ];
  const started = (options.now ?? Date.now)();
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawnFn(binary, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      resolve(runFallback(options, `Ookla spawn failed: ${(error as Error).message}`));
      return;
    }

    let buffer = '';
    let final: Record<string, unknown> | null = null;
    let settled = false;
    let stallTimer: ReturnType<typeof setTimeout>;
    const maxTimer = setTimeout(() => {
      if (settled) return;
      if (child.pid) killOoklaTree(child.pid, options.killTree);
      finish(err({ code: 'TIMEOUT', message: 'Speed test exceeded 150s limit', retryable: true }));
    }, options.maxMs ?? OOKLA_MAX_MS);

    const armStall = (): void => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        if (settled) return;
        if (child.pid) killOoklaTree(child.pid, options.killTree);
        finish(err({ code: 'TIMEOUT', message: 'Speed test stalled for 30s', retryable: true }));
      }, options.stallMs ?? OOKLA_STALL_MS);
    };

    function finish(result: Result<SpeedResult>): void {
      if (settled) return;
      settled = true;
      clearTimeout(stallTimer);
      clearTimeout(maxTimer);
      resolve(result);
    }

    child.stdout?.on('data', (chunk: Buffer | string) => {
      armStall();
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const event = parseOoklaLine(line);
        if (!event) continue;
        if (event.type === 'result') final = event;
        const progress = ooklaProgressEvent(event);
        if (progress) options.onProgress?.(progressFrom(progress));
      }
    });
    child.on('error', (error) => {
      finish(err({ code: 'UNKNOWN', message: error.message, retryable: true }));
    });
    child.on('close', () => {
      if (settled) return;
      if (buffer.trim()) {
        const event = parseOoklaLine(buffer);
        if (event?.type === 'result') final = event;
      }
      if (!final) {
        finish(err({ code: 'UNKNOWN', message: 'Ookla produced no result', retryable: true }));
        return;
      }
      const parsed = resultToFinal(final, null, null, String(final.engine ?? 'ookla'));
      const failed = parsed.download_mbps === null || parsed.upload_mbps === null;
      finish(
        failed
          ? err({ code: 'UNKNOWN', message: 'Ookla result was incomplete', retryable: true })
          : ok({
              id: `speed-${started}`,
              timestamp: started,
              status: 'complete',
              downMbps: parsed.download_mbps,
              upMbps: parsed.upload_mbps,
              latencyMs: parsed.ping_ms,
              jitterMs: parsed.jitter_ms,
              lossPct: 0,
              errorMessage: `Ookla CLI (${parsed.engine})`,
            }),
      );
    });
    armStall();
  });
}
