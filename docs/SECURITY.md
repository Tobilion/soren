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

## Code signing (Phase 6f) — NOT DONE

The NSIS installer produced by `npm run dist` is **unsigned**: no Authenticode
certificate is available in this environment, and `electron-builder.yml` has no
`certificateFile`/`sign` configuration. Consequences:

- Windows SmartScreen will warn "Windows protected your PC" on first run. The user
  must choose "More info → Run anyway". This is an OS warning about publisher
  identity, not a Soren-specific defect.
- There is no enforced publisher identity or tamper signature yet.
- Signing requires obtaining an OV/EV code-signing certificate and adding its
  configuration to `electron-builder.yml`; it is deliberately out of scope here.
