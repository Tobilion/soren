// Tests for atomicWriteJson (write temp → fsync → rename, .bak) — Phase 6c.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { atomicWriteJson, writeTempFile } from '../atomicJson';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-atomic-'));
const fixture = path.join(__dirname, 'fixtures', 'atomicCrashChild.ts');

describe('atomicWriteJson (Phase 6c)', () => {
  it('writes a file and reads it back', async () => {
    const file = path.join(dir, 'settings.json');
    await atomicWriteJson(file, { a: 1 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ a: 1 });
  });

  it('keeps a .bak of the previous file on overwrite', async () => {
    const file = path.join(dir, 'themes.json');
    await atomicWriteJson(file, { v: 1 });
    await atomicWriteJson(file, { v: 2 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ v: 2 });
    expect(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8'))).toEqual({ v: 1 });
  });

  it('a process killed between temp write and rename leaves the original intact and a .tmp behind', () => {
    const file = path.join(dir, 'crash.json');
    fs.writeFileSync(file, JSON.stringify({ original: true }));

    const child = spawnSync(process.execPath, ['--import', 'tsx', fixture, file], {
      encoding: 'utf8',
      timeout: 30_000,
    });
    expect(child.status).not.toBe(0);
    expect(child.error).toBeUndefined();
    // Original untouched; temp file left behind (visible for recovery).
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ original: true });
    const staleTmp = fs.readdirSync(dir).find((name) => name.endsWith('.tmp'));
    expect(staleTmp).toBeDefined();
    if (staleTmp) fs.rmSync(path.join(dir, staleTmp), { force: true });
  });

  it('writeTempFile returns the temp path without renaming', () => {
    const file = path.join(dir, 'writer.json');
    const tmp = writeTempFile(file, { ok: true });
    expect(fs.existsSync(tmp)).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
    // Manual commit via atomicWriteJson semantics is the only rename path.
  });
});
