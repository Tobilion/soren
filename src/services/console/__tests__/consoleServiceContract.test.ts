// Phase 8g — the same ConsoleService contract must pass for mock and real.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MockStorageService } from '@/services/storage/storage.mock';
import { MockConsoleService } from '@/services/console/console.mock';
import { RealConsoleService } from '@/services/console/console.real';
import type { ConsoleService } from '@/services/console/console.types';

async function assertContract(service: ConsoleService): Promise<void> {
  const interpreted = await service.interpret('git status');
  expect(interpreted.ok).toBe(true);
  expect(service.getProjects().length).toBeGreaterThan(0);
  expect((await service.getHistory()).ok).toBe(true);
  expect((await service.createCheckpoint('oja')).ok).toBe(true);
  expect((await service.togglePinHistory('missing-id')).ok).toBe(true);
  expect((await service.clearHistory()).ok).toBe(true);
}

describe('ConsoleService contract (Phase 8g)', () => {
  it('passes with MockConsoleService', async () => {
    await assertContract(new MockConsoleService(() => new MockStorageService()));
  });

  it('passes with RealConsoleService', async () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-console-contract-'));
    await assertContract(new RealConsoleService({ projectRootFor: () => temp }));
  });
});
