// Phase 7b — real probe wiring tests (no network access: injectable seams).

import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import {
  fakeChildProcess,
  pingArgs,
  probeWithFallback,
  runOsPing,
  tcpProbe,
  type RequestLike,
  type ResponseLike,
  type SocketLike,
} from '../probes';

describe('NetPulse real probes (Phase 7b)', () => {
  it('uses an args array with shell:false for OS ping', async () => {
    const calls: Array<{ command: string; args: string[]; options: { shell: boolean } }> = [];
    const child = fakeChildProcess();
    const result = runOsPing('1.1.1.1', {
      platform: 'win32',
      spawnFn: (command, args, options) => {
        calls.push({ command, args, options });
        queueMicrotask(() => {
          child.stdout.emit('data', 'Reply from 1.1.1.1: bytes=32 time=18ms TTL=56');
          child.emit('close', 0);
        });
        return child as unknown as ChildProcess;
      },
    });

    expect(await result).toMatchObject({ target: '1.1.1.1', averageMs: 18 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.command).toBe('ping');
    expect(calls[0]!.args).toEqual(['-n', '2', '-w', '1000', '1.1.1.1']);
    expect(calls[0]!.options.shell).toBe(false);
    expect(pingArgs('example.com', 'linux')).toEqual(['-c', '2', '-W', '1', 'example.com']);
  });

  it('falls back to TCP when ICMP is blocked', async () => {
    const socket = new EventEmitter() as SocketLike;
    socket.setTimeout = vi.fn(() => socket);
    socket.destroy = vi.fn();

    const result = await probeWithFallback('1.1.1.1', {
      platform: 'win32',
      spawnFn: () => {
        const child = fakeChildProcess();
        queueMicrotask(() => child.emit('close', 1));
        return child as unknown as ChildProcess;
      },
      connectFn: () => {
        setTimeout(() => socket.emit('connect'), 0);
        return socket;
      },
    });
    expect(result.ping).toBeNull();
    expect(result.fallback.via).toBe('tcp');
    expect(result.fallback.ok).toBe(true);
  });

  it('reports TCP timeout without throwing', async () => {
    const socket = new EventEmitter() as SocketLike;
    socket.setTimeout = vi.fn(() => socket);
    socket.destroy = vi.fn();
    queueMicrotask(() => socket.emit('timeout'));
    const result = await tcpProbe('1.1.1.1', 443, 10, { connectFn: () => socket });
    expect(result).toMatchObject({ ok: false, via: 'tcp', detail: 'timeout' });
    expect(socket.destroy).toHaveBeenCalled();
  });

  it('falls back to HTTPS when TCP fails', async () => {
    const tcpSocket = new EventEmitter() as SocketLike;
    tcpSocket.setTimeout = vi.fn(() => tcpSocket);
    tcpSocket.destroy = vi.fn();

    const response = new EventEmitter() as ResponseLike;
    response.statusCode = 200;
    response.resume = vi.fn();
    const request = new EventEmitter() as RequestLike;
    request.destroy = vi.fn();
    request.end = vi.fn();

    const result = await probeWithFallback('1.1.1.1', {
      platform: 'win32',
      spawnFn: () => {
        const child = fakeChildProcess();
        queueMicrotask(() => child.emit('close', 1));
        return child as unknown as ChildProcess;
      },
      connectFn: () => {
        setTimeout(() => tcpSocket.emit('error', new Error('refused')), 0);
        return tcpSocket;
      },
      requestFn: (_options, callback) => {
        request.once('response', callback);
        setTimeout(() => request.emit('response', response), 0);
        return request;
      },
    });
    expect(result.fallback).toMatchObject({ ok: true, via: 'https' });
  });
});
