// Tests for the StorageService key/namespace hardening rules (src/core/storage/keys.ts).

import { describe, expect, it } from 'vitest';
import {
  storageKeyNamespace,
  storageKeyViolation,
  STORAGE_KEY_MAX_LENGTH,
  STORAGE_KEY_NAMESPACES,
} from '@/core/storage/keys';
import { STORAGE_KEYS } from '@/core/storage';

describe('storageKeyViolation (Phase 6c fixes)', () => {
  it('allows a valid namespace key', () => {
    expect(storageKeyViolation('notes:my-key')).toBeNull();
    expect(storageKeyViolation('flashcards.v1')).toBeNull();
  });

  it('rejects empty and overlong keys', () => {
    expect(storageKeyViolation('')).toMatch(/non-empty string/);
    const long = `notes:${'a'.repeat(STORAGE_KEY_MAX_LENGTH - 6)}`;
    expect(storageKeyViolation(`${long}x`)).toMatch(/exceeds/);
    expect(storageKeyViolation(`notes:${'a'.repeat(STORAGE_KEY_MAX_LENGTH - 6)}`)).toBeNull();
  });

  it('rejects characters outside the allowed set', () => {
    expect(storageKeyViolation('notes:bad key')).toMatch(/characters outside/);
    expect(storageKeyViolation('notes:has?question')).toMatch(/characters outside/);
  });

  it('rejects forbidden segments anywhere in the key', () => {
    expect(storageKeyViolation('notes:__proto__:x')).toMatch(/forbidden segment '__proto__'/);
    expect(storageKeyViolation('prototype')).toMatch(/forbidden/);
  });

  it('rejects namespaces outside the allowlist', () => {
    expect(storageKeyViolation('legacy:key')).toMatch(/not in the allowed namespaces/);
    expect(storageKeyViolation('unknown.key')).toMatch(/not in the allowed namespaces/);
  });

  it('STORAGE_KEY_NAMESPACES covers every Storage_KEYS namespace (guard test)', () => {
    const used = new Set(Object.values(STORAGE_KEYS).map(storageKeyNamespace));
    for (const namespace of used) {
      expect(STORAGE_KEY_NAMESPACES).toContain(namespace);
    }
  });
});
