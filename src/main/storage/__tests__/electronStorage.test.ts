// Tests for ElectronStorageService (StorageService over SqliteStore) — Phase 6c.

import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { createElectronStorage } from '../electronStorage';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-storage-'));
const dbFile = path.join(dir, 'soren.db');

const store = SqliteStore.open(dbFile);
const storage = createElectronStorage(store);

beforeEach(async () => {
  await storage.clear();
});

describe('ElectronStorageService (Phase 6c)', () => {
  it('round-trips values through set/get', async () => {
    const okSet = await storage.set('note:1', { hello: 'world', n: 3 });
    expect(okSet.ok).toBe(true);
    const res = await storage.get<{ hello: string; n: number }>('note:1');
    expect(res.ok && res.value).toEqual({ hello: 'world', n: 3 });
  });

  it('overwrites an existing key without changing its count', async () => {
    await storage.set('note:1', { v: 1 });
    await storage.set('note:1', { v: 2 });
    const res = await storage.get<{ v: number }>('note:1');
    expect(res.ok && res.value).toEqual({ v: 2 });
    const keys = await storage.keys('note:');
    expect(keys.ok && keys.value).toEqual(['note:1']);
  });

  it('get on a missing key returns ok(null)', async () => {
    const res = await storage.get('missing:key');
    expect(res.ok && res.value).toBeNull();
  });

  it('remove deletes only the requested key', async () => {
    await storage.set('a:1', 1);
    await storage.set('a:2', 2);
    await storage.remove('a:1');
    const removed = await storage.get('a:1');
    expect(removed.ok && removed.value).toBeNull();
    const kept = await storage.get<number>('a:2');
    expect(kept.ok && kept.value).toBe(2);
  });

  it('keys() and keys(prefix) match a literal prefix', async () => {
    await storage.set('k:a', 1);
    await storage.set('k:b', 2);
    await storage.set('k_escaped', 3);
    await storage.set('ka', 4);
    await storage.set('other:c', 5);

    const allKeys = await storage.keys();
    expect(allKeys.ok && allKeys.value).toEqual(['k:a', 'k:b', 'k_escaped', 'ka', 'other:c']);

    const colonPrefix = await storage.keys('k:');
    expect(colonPrefix.ok && colonPrefix.value).toEqual(['k:a', 'k:b']);

    // `_` is a LIKE wildcard; prefix matching must treat it literally.
    const underscorePrefix = await storage.keys('k_');
    expect(underscorePrefix.ok && underscorePrefix.value).toEqual(['k_escaped']);
  });

  it('clear(prefix) deletes only matching keys', async () => {
    await storage.set('k:a', 1);
    await storage.set('k:b', 2);
    await storage.set('other:c', 3);
    await storage.clear('k:');
    const remaining = await storage.keys();
    expect(remaining.ok && remaining.value).toEqual(['other:c']);
  });

  it('rejects values that JSON cannot represent', async () => {
    const undefinedValue = await storage.set('bad:1', undefined);
    expect(undefinedValue.ok).toBe(false);
    if (!undefinedValue.ok) expect(undefinedValue.error.code).toBe('INVALID');

    const bigintValue = await storage.set('bad:2', BigInt(1) as unknown);
    expect(bigintValue.ok).toBe(false);
    if (!bigintValue.ok) expect(bigintValue.error.code).toBe('INVALID');

    const keys = await storage.keys('bad:');
    expect(keys.ok && keys.value).toEqual([]);
  });

  it('returns INVALID when stored JSON is corrupt', async () => {
    store.run(
      "INSERT INTO storage_kv (key, value, updatedAt) VALUES ('corrupt:1', '{bad json', 0)",
    );
    const res = await storage.get('corrupt:1');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('INVALID');
  });
});
