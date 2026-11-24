import { err, ok, type Result, type StorageService } from '@/contract';
import { getMockControls, useMockControlsStore } from '../mockControls/mockControls.store';

const STORAGE_PREFIX = 'soren:';

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockStorageService implements StorageService {
  private memoryFallback = new Map<string, string>();

  private readRaw(fullKey: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(fullKey);
    }
    return this.memoryFallback.get(fullKey) ?? null;
  }

  private writeRaw(fullKey: string, raw: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(fullKey, raw);
      return;
    }
    this.memoryFallback.set(fullKey, raw);
  }

  private removeRaw(fullKey: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(fullKey);
      return;
    }
    this.memoryFallback.delete(fullKey);
  }

  private allRawKeys(): string[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      const out: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          out.push(k);
        }
      }
      return out;
    }
    return Array.from(this.memoryFallback.keys());
  }

  async get<T>(key: string): Promise<Result<T | null>> {
    const controls = getMockControls();
    if (controls.slowStorageMs > 0) {
      await wait(controls.slowStorageMs);
    }

    if (controls.storageFaultMode === 'timeout') {
      return err({
        code: 'TIMEOUT',
        message: `Storage read timed out for "${key}".`,
        retryable: true,
      });
    }
    if (controls.storageFaultMode === 'denied') {
      return err({
        code: 'DENIED',
        message: `Permission denied reading "${key}".`,
        retryable: false,
      });
    }
    if (controls.storageFaultMode === 'empty') {
      return ok(null);
    }
    if (controls.storageFaultMode === 'malformed') {
      return err({
        code: 'INVALID',
        message: `Malformed JSON payload returned for "${key}".`,
        retryable: false,
        details: 'Simulated malformed payload from MockControls.',
      });
    }

    if (controls.corruptLayoutOnNextLoad && key === 'layout.v1') {
      useMockControlsStore.getState().setCorruptLayoutOnNextLoad(false);
      return ok({ corrupt: true, windows: 'not-an-array' } as unknown as T);
    }

    try {
      const raw = this.readRaw(`${STORAGE_PREFIX}${key}`);
      if (raw === null) return ok(null);
      const parsed = JSON.parse(raw) as T | null;
      if (parsed === null) {
        return err({
          code: 'INVALID',
          message: `Stored value for "${key}" is null.`,
          retryable: false,
        });
      }
      if (
        controls.storageFaultMode === 'partial' &&
        key === 'layout.v1' &&
        parsed &&
        typeof parsed === 'object'
      ) {
        const clone = { ...(parsed as Record<string, unknown>) };
        if (Array.isArray(clone.windows)) {
          clone.windows = clone.windows.slice(0, 1);
        }
        return ok(clone as T);
      }
      return ok(parsed);
    } catch (error) {
      return err({
        code: 'INVALID',
        message: `Stored value for "${key}" could not be parsed.`,
        retryable: false,
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async set<T>(key: string, value: T): Promise<Result<void>> {
    const controls = getMockControls();
    if (controls.slowStorageMs > 0) {
      await wait(controls.slowStorageMs);
    }

    if (controls.failNextSave) {
      useMockControlsStore.getState().setFailNextSave(false);
      return err({
        code: 'UNKNOWN',
        message: `Failed to persist "${key}" (simulated write failure).`,
        retryable: true,
      });
    }
    if (controls.storageFaultMode === 'timeout') {
      return err({
        code: 'TIMEOUT',
        message: `Storage write timed out for "${key}".`,
        retryable: true,
      });
    }
    if (controls.storageFaultMode === 'denied') {
      return err({
        code: 'DENIED',
        message: `Permission denied writing "${key}".`,
        retryable: false,
      });
    }

    try {
      this.writeRaw(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
      return ok(undefined);
    } catch (error) {
      return err({
        code: 'UNKNOWN',
        message: `Unable to write "${key}" to local storage.`,
        retryable: true,
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async remove(key: string): Promise<Result<void>> {
    this.removeRaw(`${STORAGE_PREFIX}${key}`);
    return ok(undefined);
  }

  async keys(prefix = ''): Promise<Result<string[]>> {
    const all = this.allRawKeys()
      .map((k) => k.slice(STORAGE_PREFIX.length))
      .filter((k) => k.startsWith(prefix));
    return ok(all);
  }

  async clear(prefix = ''): Promise<Result<void>> {
    for (const fullKey of this.allRawKeys()) {
      const shortKey = fullKey.slice(STORAGE_PREFIX.length);
      if (shortKey.startsWith(prefix)) {
        this.removeRaw(fullKey);
      }
    }
    return ok(undefined);
  }

  watchKey(key: string, onChange: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const fullKey = `${STORAGE_PREFIX}${key}`;
    const handler = (e: StorageEvent) => {
      if (e.key === fullKey) {
        onChange();
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }

  claimOnce(claimKey: string, ttlMs = 30_000): boolean {
    const fullKey = `${STORAGE_PREFIX}claim.${claimKey}`;
    const now = Date.now();
    try {
      const existing = this.readRaw(fullKey);
      if (existing) {
        const exp = Number(existing);
        if (Number.isFinite(exp) && exp > now) {
          return false;
        }
      }
      const token = `${now + ttlMs}:${Math.random().toString(36).slice(2, 7)}`;
      this.writeRaw(fullKey, String(now + ttlMs));
      // Best-effort check-after-write for concurrent localStorage tabs
      const verify = this.readRaw(fullKey);
      void token;
      return verify === String(now + ttlMs);
    } catch {
      return true;
    }
  }
}
