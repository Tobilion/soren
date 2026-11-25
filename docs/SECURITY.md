# Soren — Security Notes

Consolidates what is enforced and what is advisory at the IPC boundary.

## Per-App permissions are advisory today

`registerIpcHandlers` (Phase 6b/6c) applies one permission set per channel
(`new Set(['storage'])` in `src/main/storage/electronStorageIpc.ts`). Resolving
`AppDefinition.manifest.permissions` per caller is planned for Phase 6g; until
then any renderer that can reach the channel may invoke it.

## What is the real boundary today (Phase 6c)

- **Zod validation, both directions:** request and response validated in `src/contract/ipc.ts`
  (`validateChannelInput` / `validateChannelOutput`) on the main side and again in the preload
  (`WindowSorenApi.invoke`). Declared channels only (`IPC_SCHEMAS`).
- **Key allowlist:** `src/core/storage/keys.ts` — allowed namespaces, charset `[a-zA-Z0-9._:-]`,
  200-char limit, `__proto__` / `prototype` / `constructor` segments rejected.
- **Value cap:** 5 MB (`STORAGE_VALUE_MAX_BYTES`), enforced in `StorageService`.
- **`clear()` requires a non-empty allowed prefix.**
- **TLS/origin scoping** lives in the renderer app; main channels are validated only as above.
