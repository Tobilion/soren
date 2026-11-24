// Tests for atomicWriteJson (write temp → fsync → rename, .bak) — Phase 6c.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { atomicWriteJson } from '../atomicJson';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-atomic-'));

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
});
