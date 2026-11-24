import assert from 'node:assert/strict';
import { test } from 'vitest';
import { useMockControlsStore } from '@/services/mockControls/mockControls.store';
import { MockStorageService } from '../storage.mock';

test('MockStorageService handles normal set/get and simulated failure modes', async () => {
  useMockControlsStore.getState().resetAll();
  const storage = new MockStorageService();

  const writeRes = await storage.set('sample.key', { hello: 'soren' });
  assert.equal(writeRes.ok, true);

  const readRes = await storage.get<{ hello: string }>('sample.key');
  assert.equal(readRes.ok, true);
  if (readRes.ok) {
    assert.deepEqual(readRes.value, { hello: 'soren' });
  }

  useMockControlsStore.getState().setFailNextSave(true);
  const failRes = await storage.set('sample.key', { hello: 'fail' });
  assert.equal(failRes.ok, false);

  useMockControlsStore.getState().setStorageFaultMode('denied');
  const deniedRes = await storage.get('sample.key');
  assert.equal(deniedRes.ok, false);
  if (!deniedRes.ok) {
    assert.equal(deniedRes.error.code, 'DENIED');
  }

  useMockControlsStore.getState().resetAll();
});
