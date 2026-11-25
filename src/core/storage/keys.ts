// Storage key + value hardening (Phase 6c fixes):
//  - keys: non-empty, <= 200 chars, charset [a-zA-Z0-9._:-], no forbidden segments
//    (`__proto__`, `prototype`, `constructor`), first segment in STORAGE_KEY_NAMESPACES
//  - values: JSON byte length <= STORAGE_VALUE_MAX_BYTES (5 MB)
//
// Enforced by `StorageService` (electronStorage.ts). The in-memory mock
// (src/services/storage/storage.mock.ts) stays permissive — it has no filesystem
// trust boundary, and its keys come from STORAGE_KEYS constants in tests/production.

export const STORAGE_KEY_MAX_LENGTH = 200;
export const STORAGE_VALUE_MAX_BYTES = 5 * 1024 * 1024;

/** Allowlist of top-level key namespaces; keep in sync when adding STORAGE_KEYS entries. */
export const STORAGE_KEY_NAMESPACES: readonly string[] = [
  'layout',
  'appearance',
  'windows',
  'wallpaper',
  'workspaces',
  'dock',
  'scenes',
  'shortcuts',
  'notifications',
  'palette',
  'ask',
  'notes',
  'reminders',
  'flashcards',
  'toolbox',
  'tool',
  'focus',
  'timers',
  'network',
  'console',
  // Stage A (localStorage) keys use the `soren:` prefix; Soren keys are namespace-free.
  'soren',
];

const KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/;
const FORBIDDEN_KEY_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);

/** Top-level namespace of a key (text before the first `.`, `:` or `-`). */
export function storageKeyNamespace(key: string): string {
  return key.split(/[.:-]/)[0];
}

/**
 * Returns a human-readable violation string, or null when the key is acceptable.
 * A service returns this as `err INVALID`; the IPC layer relies on the service.
 */
export function storageKeyViolation(key: string): string | null {
  if (typeof key !== 'string' || key.length === 0) {
    return 'Key must be a non-empty string';
  }
  if (key.length > STORAGE_KEY_MAX_LENGTH) {
    return `Key exceeds ${STORAGE_KEY_MAX_LENGTH} characters (got ${key.length})`;
  }
  if (!KEY_PATTERN.test(key)) {
    return `Key contains characters outside the allowed set [a-zA-Z0-9._:-]: ${JSON.stringify(key)}`;
  }
  for (const segment of key.split(/[.:-]/)) {
    if (FORBIDDEN_KEY_SEGMENTS.has(segment)) {
      return `Key contains the forbidden segment '${segment}'`;
    }
  }
  const namespace = storageKeyNamespace(key);
  if (!STORAGE_KEY_NAMESPACES.includes(namespace)) {
    return `Key namespace '${namespace}' is not in the allowed namespaces list`;
  }
  return null;
}

/** Returns a violation message for a JSON string value, or null when acceptable. */
export function storageValueViolation(json: string): string | null {
  const bytes = Buffer.byteLength(json, 'utf8');
  if (bytes > STORAGE_VALUE_MAX_BYTES) {
    return `Value exceeds ${STORAGE_VALUE_MAX_BYTES} bytes (got ${bytes})`;
  }
  return null;
}
