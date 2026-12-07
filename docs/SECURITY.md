# Soren — Security Notes

Consolidates what is enforced and what is advisory at the IPC boundary.

## Per-App permissions are declaration-enforced, not caller-isolated

`registerIpcHandlers` (Phase 6b/6c) applies one permission set per channel. Phase
10 adds `registerPowerToolIpc`, which refuses to register a channel unless the
tool's declaration in `src/contract/powerTools.ts` contains every required
permission, and the bridge re-checks that declared set on each invocation. An
undeclared action therefore has no handler and a mismatched set is denied.

The renderer is still one trusted bundle, so the bridge cannot distinguish which
App is calling: a channel registered by one tool is reachable by renderer code
from another App. Resolving `AppDefinition.manifest.permissions` per caller
remains future work. The real protection for file and process actions is the
per-tool declaration plus the picker allow-lists and confirmation flow.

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
