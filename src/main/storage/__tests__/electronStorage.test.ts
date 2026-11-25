// Tests for ElectronStorageService (StorageService over SqliteStore) — Phase 6c + fixes.
// All keys used here live in the allowed namespaces (see src/core/storage/keys.ts).

import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteStore } from '@/core/storage/sqliteStore';
import { STORAGE_KEY_MAX_LENGTH, STORAGE_VALUE_MAX_BYTES } from '@/core/storage/keys';
import { createElectronStorage } from '../electronStorage';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soren-storage-'));
const dbFile = path.join(dir, 'soren.db');

const store = SqliteStore.open(dbFile);
const storage = createElectronStorage(store);

beforeEach(async () => {
  await storage.clear('notes:');
  await storage.clear('layout:');
});

const expectInvalid = async (result: { ok: boolean; error?: { code: string } }) => {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error?.code).toBe('INVALID');
};

describe('ElectronStorageService (Phase 6c)', () => {
  it('round-trips values through set/get', async () => {
    const okSet = await storage.set('notes:1', { hello: 'world', n: 3 });
    expect(okSet.ok).toBe(true);
    const res = await storage.get<{ hello: string; n: number }>('notes:1');
    expect(res.ok && res.value).toEqual({ hello: 'world', n: 3 });
  });

  it('overwrites an existing key without changing its count', async () => {
    await storage.set('notes:1', { v: 1 });
    await storage.set('notes:1', { v: 2 });
    const res = await storage.get<{ v: number }>('notes:1');
    expect(res.ok && res.value).toEqual({ v: 2 });
    const keys = await storage.keys('notes:');
    expect(keys.ok && keys.value).toEqual(['notes:1']);
  });

  it('get on a missing key returns ok(null)', async () => {
    const res = await storage.get('notes:missing');
    expect(res.ok && res.value).toBeNull();
  });

  it('remove deletes only the requested key', async () => {
    await storage.set('notes:a', 1);
    await storage.set('notes:b', 2);
    await storage.remove('notes:a');
    const removed = await storage.get('notes:a');
    expect(removed.ok && removed.value).toBeNull();
    const kept = await storage.get<number>('notes:b');
    expect(kept.ok && kept.value).toBe(2);
  });

  it('keys() and keys(prefix) match a literal prefix', async () => {
    await storage.set('notes:a', 1);
    await storage.set('notes:b', 2);
    await storage.set('notes:underscore', 3);
    await storage.set('layout:plain', 4);

    const allKeys = await storage.keys();
    expect(allKeys.ok && allKeys.value).toEqual(['layout:plain', 'notes:a', 'notes:b', 'notes:underscore']);

    const notesKeys = await storage.keys('notes:');
    expect(notesKeys.ok && notesKeys.value).toEqual(['notes:a', 'notes:b', 'notes:underscore']);

    // `_` is a LIKE wildcard; prefix matching must treat it literally.
    const underscorePrefix = await storage.keys('notes:u');
    expect(underscorePrefix.ok && underscorePrefix.value).toEqual(['notes:underscore']);
  });

  it('clear(prefix) deletes only matching keys and never accepts no prefix', async () => {
    await storage.set('notes:a', 1);
    await storage.set('notes:b', 2);
    await storage.set('layout:c', 3);
    await storage.clear('notes:');
    const remaining = await storage.keys();
    expect(remaining.ok && remaining.value).toEqual(['layout:c']);

    await expectInvalid(await storage.clear(undefined));
    await expectInvalid(await storage.clear('no:suchnamespace'));
  });
});

describe('ElectronStorageService hardening (fixes in 6c)', () => {
  it('rejects keys outside the allowed namespaces', async () => {
    for (const key of ['legacy:key', 'future:key', '__proto__', 'a b']) {
      await expectInvalid(await storage.set(key, 1));
      await expectInvalid(await storage.get(key));
      await expectInvalid(await storage.remove(key));
      await expectInvalid(await storage.keys(key));
    }
  });

  it('rejects keys over the length cap and accepts keys at exactly 200 chars', async () => {
    const longKey = `notes:${'a'.repeat(STORAGE_KEY_MAX_LENGTH - 'notes:'.length)}`;
    await expectInvalid(await storage.set(`notes:${'a'.repeat(STORAGE_KEY_MAX_LENGTH - 'notes:'.length + 1)}`, 1));

    const okSet = await storage.set(longKey, 1);
    expect(okSet.ok).toBe(true);
    const res = await storage.get(longKey);
    expect(res.ok && res.value).toBe(1);
  });

  it('rejects forbidden key segments', async () => {
    await expectInvalid(await storage.set('notes:__proto__', 1));
    await expectInvalid(await storage.set('notes:constructor', 1));
  });

  it('rejects values over the byte cap but accepts values within it', async () => {
    const big = 'x'.repeat(STORAGE_VALUE_MAX_BYTES + 1);
    await expectInvalid(await storage.set('notes:big', big));

    const withinCap = 'x'.repeat(1024);
    const okSet = await storage.set('notes:ok-big', withinCap);
    expect(okSet.ok).toBe(true);
  });

  it('returns INVALID when stored JSON is corrupt', async () => {
    store.run(
      "INSERT INTO storage_kv (key, value, updatedAt) VALUES ('notes:corrupt', '{bad json', 0)",
    );
    const res = await storage.get('notes:corrupt');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe('INVALID');
  });
});
