# Soren Stage B — Performance Budget Evidence (Phase 6g)

Status labels follow `docs/AGENTS.md` rule 12 (`RAN` / `MEASURED` / `READ` / `NOT RUN`).
Historical Stage A numbers live in `docs/PERF_NOTES.md`.

## Cold boot with a deliberately slow engine — `MEASURED`

Method: `npm run build && npm run electron:build`, then launched
`node_modules/electron/dist/electron.exe .` on this Windows machine (Electron 45.4.1)
with `SOREN_SERVICE_BOOT_MS=10000`, so every utility-process engine reported ready
after 10 seconds. Timestamps were read from `%APPDATA%\Soren\logs\main.log`
(emitted by the `did-finish-load` handler and the supervisor).

| Measurement | Value | Budget |
|---|---|---|
| Renderer first paint after `app.whenReady()` | **1,183 ms** | **< 2,000 ms** |
| Engine start order | after first paint (`setImmediate`) | required |
| Engine ready after a 10 s simulated boot | all four services `ready` at ~10 s; shell alive and logging throughout | must not block shell |
| Failing engine | unit-tested: 15 s timeout → `failed` + `retryable`, capped exponential restart | required |

`RAN`: `npx vitest run src/main/services` — 6 tests, including the fake-clock
10-second slow-engine proof, timeout/log-tail, backoff (1 s → 2 s), Retry and
`stopAll()`. `npm test` — 44 files / 182 tests.

`NOT RUN`: mounting the TopBar/Console UI in a real Electron window and visually
screenshotting the "Starting Project Console…" state. The UI state is covered by
renderer store tests and code inspection only.

## Notes

- The Chat panel named in the Phase 6g prompt does not exist in this codebase yet
  (it is a Phase 8 deliverable); the service status stream is available for it.
- Real engines (NetPulse, Project Console, StudyFlash) are Phase 7-9 work; the
  supervised utility process today is a generic boot-simulation worker
  (`scripts/service-worker.mjs`).
