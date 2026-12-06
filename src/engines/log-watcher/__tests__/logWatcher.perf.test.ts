// Phase 10d — 500 MB tail-read budget.
//
// The file is generated outside the repository, measured, and deleted. Only the
// bounded tail window is read; the assertion fails if the whole file is pulled
// into memory.

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { readTail, DEFAULT_TAIL_BYTES } from '../tail';

const TARGET_BYTES = 500 * 1024 * 1024;

describe('500 MB log tail', () => {
  it(
    'reads only the tail and stays within the time and memory budget',
    async () => {
      const file = path.join(os.tmpdir(), `soren-log-500mb-${process.pid}-${Date.now()}.log`);
      const line = '2026-01-01T00:00:00Z INFO request completed in 12ms route=/api/health\n';
      const chunk = Buffer.from(line.repeat(Math.ceil((1024 * 1024) / line.length)));
      const handle = await fs.open(file, 'w');
      try {
        let written = 0;
        while (written < TARGET_BYTES) {
          const remaining = TARGET_BYTES - written;
          const slice = remaining >= chunk.length ? chunk : chunk.subarray(0, remaining);
          await handle.write(slice);
          written += slice.length;
        }
        await handle.write(Buffer.from('ERROR: connect ETIMEDOUT 10.0.0.4:443\n'));
      } finally {
        await handle.close();
      }

      const stat = await fs.stat(file);
      expect(stat.size).toBeGreaterThanOrEqual(TARGET_BYTES);

      const heapBefore = process.memoryUsage().heapUsed;
      const started = performance.now();
      const tail = await readTail(file);
      const durationMs = performance.now() - started;
      const heapAfter = process.memoryUsage().heapUsed;
      const heapDeltaMb = (heapAfter - heapBefore) / (1024 * 1024);

      console.log(
        `log-tail perf: size=${(stat.size / (1024 * 1024)).toFixed(1)}MB window=${(
          DEFAULT_TAIL_BYTES / 1024
        ).toFixed(0)}KB read=${durationMs.toFixed(1)}ms heapDelta=${heapDeltaMb.toFixed(1)}MB`,
      );

      expect(tail.text).toContain('ERROR: connect ETIMEDOUT 10.0.0.4:443');
      expect(tail.text.length).toBeLessThan(DEFAULT_TAIL_BYTES);
      expect(durationMs).toBeLessThan(5000);
      expect(heapDeltaMb).toBeLessThan(100);

      await fs.rm(file, { force: true });
      await expect(fs.stat(file)).rejects.toThrow();
    },
    60_000,
  );
});
