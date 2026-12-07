// Phase 10d — log patterns, parsing, tailing, watching and service guards.

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { LogEvent, LogGroup } from '@/contract/powerLogs';
import { createLogsService } from '@/main/power/logsIpc';
import { groupLogLines, parseLogText } from '../parse';
import { LOG_PATTERNS, matchLogLine } from '../patterns';
import { buildLogSnapshot, readTail } from '../tail';
import { createLogWatcher } from '../watcher';

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'soren-logs-'));
  tempDirs.push(dir);
  return dir;
}

async function tempFile(name: string, content: string | Buffer): Promise<string> {
  const dir = await tempDir();
  const file = path.join(dir, name);
  await fs.writeFile(file, content);
  return file;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for condition');
    await delay(20);
  }
}

function utf16be(text: string): Buffer {
  const body = Buffer.from(text, 'utf16le');
  for (let index = 0; index + 1 < body.length; index += 2) {
    const low = body[index];
    body[index] = body[index + 1];
    body[index + 1] = low;
  }
  return Buffer.concat([Buffer.from([0xfe, 0xff]), body]);
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }).catch(() => {})),
  );
});

describe('log patterns', () => {
  it('ships at least 30 patterns and every sample matches its own rule', () => {
    expect(LOG_PATTERNS.length).toBeGreaterThanOrEqual(30);
    const ids = new Set(LOG_PATTERNS.map((pattern) => pattern.id));
    expect(ids.size).toBe(LOG_PATTERNS.length);
    for (const pattern of LOG_PATTERNS) {
      pattern.regex.lastIndex = 0;
      expect(pattern.regex.test(pattern.sample), `${pattern.id} must match its sample`).toBe(true);
      expect(pattern.likelyCauses.length, `${pattern.id} must list a cause`).toBeGreaterThan(0);
      expect(pattern.suggestedNextStep.length, `${pattern.id} must suggest a step`).toBeGreaterThan(0);
      expect(pattern.confidence, `${pattern.id} confidence`).toBeGreaterThan(0);
      expect(pattern.confidence).toBeLessThanOrEqual(1);
    }
    expect(matchLogLine('GET /health 200 in 3ms')).toBeNull();
    const inUse = matchLogLine('Error: listen EADDRINUSE: address already in use :::3000');
    expect(inUse?.id).toBe('node-eaddrinuse');
    expect(inUse?.suggestedNextStep).toContain('Port Manager');
    expect(matchLogLine("ModuleNotFoundError: No module named 'requests'")?.id).toBe(
      'python-module-not-found',
    );
  });
});

describe('log parsing and grouping', () => {
  it('strips ANSI escapes and control characters', () => {
    const lines = parseLogText('\u001b[31mERROR: boom\u001b[0m\u0007\nplain');
    expect(lines[0]?.raw).toBe('ERROR: boom');
    expect(lines[0]?.title).toBe('No known pattern');
    expect(lines[0]?.severity).toBe('unknown');
  });

  it('groups repeats with different numbers under one key', () => {
    const lines = parseLogText(
      [
        'Error: listen EADDRINUSE: address already in use :::3000',
        'Error: listen EADDRINUSE: address already in use :::4000',
        'UnhandledPromiseRejectionWarning: TypeError: x is undefined',
      ].join('\n'),
    );
    const groups = groupLogLines(lines);
    expect(groups).toHaveLength(2);
    const repeated = groups.find((group) => group.patternId === 'node-eaddrinuse');
    expect(repeated?.count).toBe(2);
    expect(repeated?.firstLine).toBe(1);
    expect(repeated?.lastLine).toBe(2);
  });

  it('labels unknown lines with an explicit no-pattern group', () => {
    const groups = groupLogLines(parseLogText('something odd happened\n'));
    expect(groups[0]?.patternId).toBeNull();
    expect(groups[0]?.title).toBe('No known pattern');
    expect(groups[0]?.severity).toBe('unknown');
    expect(groups[0]?.confidence).toBe(0);
    expect(groups[0]?.likelyCauses).toEqual([]);
    expect(groups[0]?.suggestedNextStep).toBeNull();
  });

  it('carries causes, the suggested step and rule confidence into each group', () => {
    const groups = groupLogLines(
      parseLogText('Error: listen EADDRINUSE: address already in use :::3000\n'),
    );
    expect(groups[0]?.likelyCauses.length).toBeGreaterThan(0);
    expect(groups[0]?.suggestedNextStep).toContain('Port Manager');
    expect(groups[0]?.confidence).toBeGreaterThan(0.5);
  });
});

describe('tail reads', () => {
  it('reads only the tail and drops the partial first line', async () => {
    const content = Array.from({ length: 200 }, (_, index) => `line-${String(index).padStart(4, '0')}`).join('\n');
    const file = await tempFile('app.log', `${content}\n`);
    const tail = await readTail(file, 120);
    expect(tail.truncated).toBe(true);
    const lines = tail.text.split('\n').filter(Boolean);
    expect(lines[0]).toMatch(/^line-\d{4}$/);
    expect(lines.at(-1)).toBe('line-0199');
    expect(tail.text.length).toBeLessThan(300);
  });

  it('decodes UTF-8 BOM, UTF-16LE and UTF-16BE', async () => {
    const utf8 = await tempFile('utf8.log', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('WARN utf8\n')]));
    const le = await tempFile('le.log', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('WARN le\n', 'utf16le')]));
    const be = await tempFile('be.log', utf16be('WARN be\n'));
    expect((await readTail(utf8)).encoding).toBe('utf8');
    expect((await readTail(utf8)).text.trim()).toBe('WARN utf8');
    expect((await readTail(le)).encoding).toBe('utf16le');
    expect((await readTail(le)).text.trim()).toBe('WARN le');
    expect((await readTail(be)).encoding).toBe('utf16be');
    expect((await readTail(be)).text.trim()).toBe('WARN be');
  });

  it('builds a snapshot with parsed lines and groups', async () => {
    const file = await tempFile('snapshot.log', 'Error: ENOENT: no such file or directory\nWARN slow response\n');
    const snapshot = await buildLogSnapshot(file);
    expect(snapshot.name).toBe('snapshot.log');
    expect(snapshot.lines).toHaveLength(2);
    expect(snapshot.groups.map((group) => group.patternId)).toEqual([
      'generic-file-not-found',
      'generic-warning',
    ]);
    expect(snapshot.truncated).toBe(false);
  });
});

describe('incremental watcher', () => {
  it('tails, appends, detects truncation and stops all timers', async () => {
    const file = await tempFile('watch.log', 'INFO started\n');
    const appended: LogGroup[][] = [];
    const resets: string[] = [];
    const watcher = createLogWatcher({
      file,
      pollMs: 25,
      debounceMs: 5,
      onAppend: (groups) => appended.push(groups),
      onReset: (reason) => resets.push(reason),
      onError: (message) => {
        throw new Error(message);
      },
    });
    const snapshot = await watcher.start();
    expect(snapshot.lines).toHaveLength(1);

    await fs.appendFile(file, 'Error: listen EADDRINUSE: address already in use :::3000\n');
    await waitFor(() => appended.length > 0);
    expect(appended[0]?.[0]?.patternId).toBe('node-eaddrinuse');

    await fs.truncate(file, 0);
    await waitFor(() => resets.length > 0);
    expect(resets[0]).toBe('truncated');

    watcher.stop();
    const appendedBefore = appended.length;
    await fs.appendFile(file, 'WARN this must not be delivered\n');
    await delay(150);
    expect(appended.length).toBe(appendedBefore);
  });

  it('detects rotation when the file is replaced', async () => {
    const file = await tempFile('rotate.log', 'INFO original\n');
    const resets: string[] = [];
    const watcher = createLogWatcher({
      file,
      pollMs: 25,
      debounceMs: 5,
      onAppend: () => {},
      onReset: (reason) => resets.push(reason),
      onError: () => {},
    });
    await watcher.start();
    await fs.rename(file, `${file}.old`);
    await fs.writeFile(file, 'INFO replacement\n');
    await waitFor(() => resets.length > 0, 5000);
    expect(resets[0]).toBe('rotated');
    watcher.stop();
  });

  it('falls back to polling when fs.watch is unavailable', async () => {
    const file = await tempFile('fallback.log', 'INFO started\n');
    const appended: LogGroup[][] = [];
    const watcher = createLogWatcher({
      file,
      pollMs: 25,
      debounceMs: 5,
      watchFactory: () => {
        throw new Error('watch unavailable');
      },
      onAppend: (groups) => appended.push(groups),
      onReset: () => {},
      onError: () => {},
    });
    await watcher.start();
    await fs.appendFile(file, 'WARN polled append\n');
    await waitFor(() => appended.length > 0);
    expect(appended[0]?.[0]?.patternId).toBe('generic-warning');
    watcher.stop();
  });

  it('keeps UTF-16 appended chunks intact', async () => {
    const file = await tempFile(
      'utf16-watch.log',
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('INFO start\n', 'utf16le')]),
    );
    const appended: LogGroup[][] = [];
    const watcher = createLogWatcher({
      file,
      pollMs: 25,
      debounceMs: 5,
      onAppend: (groups) => appended.push(groups),
      onReset: () => {},
      onError: () => {},
    });
    await watcher.start();
    await fs.appendFile(file, Buffer.from('ERROR: ETIMEDOUT\n', 'utf16le'));
    await waitFor(() => appended.length > 0);
    expect(appended[0]?.[0]?.patternId).toBe('net-timeout');
    watcher.stop();
  });
});

describe('logs service path guards', () => {
  it('refuses to open a path before the picker selected it', async () => {
    const file = await tempFile('guard.log', 'INFO guarded\n');
    const service = createLogsService();
    const denied = await service.open(file);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.message).toContain('picker');
  });

  it('allows a picked file, lists a picked folder, and emits watch events', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'app.log');
    await fs.writeFile(file, 'INFO started\n');
    await fs.writeFile(path.join(dir, 'notes.txt'), 'plain text\n');
    await fs.writeFile(path.join(dir, 'binary.bin'), 'ignored\n');
    const other = await tempDir();
    const events: LogEvent[] = [];
    const picks: string[] = [];
    const service = createLogsService({
      pick: async () => ({ canceled: false, filePaths: [picks.shift() ?? ''] }),
      send: (event) => events.push(event),
      watcherOptions: { pollMs: 25, debounceMs: 5 },
    });

    picks.push(file);
    const picked = await service.pickFile();
    expect(picked.path).toBe(file);
    const opened = await service.open(file);
    expect(opened.ok).toBe(true);

    picks.push(dir);
    const folder = await service.pickFolder();
    expect(folder.path).toBe(dir);
    const listed = await service.listFolder(dir);
    expect(listed.ok).toBe(true);
    if (listed.ok) {
      expect(listed.files.map((entry) => entry.name).sort()).toEqual(['app.log', 'notes.txt']);
    }
    const refused = await service.listFolder(other);
    expect(refused.ok).toBe(false);

    const started = await service.watchStart(file);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    await fs.appendFile(file, 'ERROR: ENOENT: no such file or directory\n');
    await waitFor(() => events.some((event) => event.kind === 'append'));
    const append = events.find((event) => event.kind === 'append');
    expect(append?.watchId).toBe(started.watchId);
    if (append?.kind === 'append') {
      expect(append.groups[0]?.patternId).toBe('generic-file-not-found');
    }

    expect(service.watchStop(started.watchId)).toEqual({ ok: true });
    const count = events.length;
    await fs.appendFile(file, 'WARN after stop\n');
    await delay(150);
    expect(events.length).toBe(count);
  });
});
