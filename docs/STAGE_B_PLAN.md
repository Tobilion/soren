# Soren Stage B — Phases 6–12 Plan (Draft)

Confirmed by Phase 6.0 audit. Phases are ordered by dependency. Sub-steps are
sized to fit one OpenCode session each; audit (Prompt 3, `soren-03-audit-prompt.md`)
after every phase, tag + commit after each sub-step (`phase-N-done`, plus `pre-<name>`
tags before risky refactors).

## 6 — Wrap (Electron shell, persistence, tray, notifications)
- **6a Electron scaffold** — main/preload/renderer, TS strict, secure BrowserWindow config, CSP, single-instance lock, app user model ID, window state persistence, crash/unhandledRejection logging. **Pin Electron version here (VERIFIED at pin time).**
- **6b IPC bridge** — `src/contract/ipc.ts`, Zod schemas, typed `window.soren`, main handlers with per-App permission checks.
- **6c Real storage** — DONE: `node:sqlite` (`SqliteStore` + `storage_kv`), `PRAGMA user_version` migrations with synchronous backup-before-migrate and rollback, atomic JSON writes, `storage:*` IPC with separate request/response validation. Verified inside Electron 45.4.1 (Node 24.22.3): `SQLITE_STORAGE=OK`. Packaged/asar verification deferred to 6f (no packaging pipeline yet). User-requested fixes applied post-commit: hardening (namespaces/caps), VACUUM INTO backups, corrupt-DB recovery dialog, quick_check on open, `storage:integrity`, `bench:db` (95.8 MB open ≈ 130 ms).
- **6d Data migration from Stage A** — DONE: Notes TopBar Export/Import Stage A buttons (`storage:stageA:export|dryrun|import`, idempotent), `src/contract/stageA.ts` + `src/main/storage/stageAImport.ts`.
- **6e Tray + scheduler + notifications** — DONE: tray icon + close-to-tray + main-process scheduler (reminders table, `SchedulerTickResult` reuse), native Notifications, missed-reminder computation on startup, `scheduler:missed` IPC, DND toggle; documented-honest Focus Assist note. User-requested fixes applied: reminders table as single source of truth (renderer tick + `reminders.v1` path disabled, two-window/restart proof), action delivery over `reminder:action` with a ready-queue, single drift-corrected next-due timer re-armed on save/resume/unlock with fake-clock tests, main-owned DND (`dnd:get`/`dnd:set`/`dnd:changed`), and idempotent clean shutdown on tray Quit / `before-quit` / Windows `session-end` (children, scheduler, tray, storage) with single-instance focus extracted into a tested helper.
- **6e2 WebGL check** — verify logo reveal on this machine; fallback path if WebGL2 fails.
- **6f Packaging** — DONE: `electron-builder` 26.18.0 NSIS (per-user, `perMachine: false`, no elevation), generated `assets/icon.ico|png`, version 1.0.0, `npm run dist` (Vite + main + preload + NSIS). `RAN`: silent install/uninstall on this machine, packaged app launched and wrote `%APPDATA%\Soren\logs\main.log` with no tray error. Code signing **not done** (unsigned installer → SmartScreen warning, documented in `docs/SECURITY.md`). One transient Windows EBUSY while rcedit wrote the exe; a retry succeeded.
- **6g Service supervisor and non-blocking boot** — DONE (part 1): `ServiceStatus` contract + `services:status|watch|retry` IPC; main `ServiceSupervisor` starts four utility processes after first paint with a 15 s timeout, capped exponential backoff, Retry and `stopAll()` on quit. TopBar service chip + Console "Starting Project Console…" / Retry UI; input stays editable while booting. `MEASURED` first paint **1,183 ms** with a 10 s simulated engine (`docs/PERF.md`); 6 supervisor tests RAN. Chat panel does not exist yet (Phase 8); real engines land in Phases 7-9.

## 7 — Real Network (NetPulse engine; parity-first rules apply)
- **7a Pure ping/outage logic** — DONE: `src/engines/netpulse/speedtestJsonl.ts` (renamed from `ping.ts` to name the Speedtest JSONL parser; OS ping parser now lives in `osPing.ts`) ports `ookla_parse.py`; `outage.ts` ports `db.py` classification and reuses the pure multi-target outage state machine; 11 characterization tests RAN.
- **7b Real utility process + probes** — DONE: `src/engines/netpulse/worker.ts` runs as a utility process and uses `child_process.spawn` with an args array and `shell:false` for OS ping; `osPing.ts` parses 10 localized/cross-platform outputs; TCP:443 → HTTPS HEAD fallback when ICMP is blocked. Main wires powerMonitor suspend/resume (>60 s gap reset), stops polling while the window is hidden/minimized, and logs real tick observations. Still simulated: `scripts/service-worker.mjs` for console/studyflash/storage; Stage A mock network services until 7d.
- **7c SQLite storage** — DONE: `src/engines/netpulse/storage.ts` adds migration v3 (`netpulse_samples`, `netpulse_tests`, `netpulse_outages`, indexes incl. partial unique hourly bucket), 30-day raw→hourly downsampling, idempotent retention, raw-sample size cap (oldest dropped), and 4 tests. Not yet wired into the utility process (7d/7e).
- **7d Real service behind NetworkService** — DONE: worker persists samples to SQLite (env `SOREN_DB_FILE`), main persists outages, `network:*` IPC channels back `RealNetworkService`; `services/index.ts` selects real in Electron, mock in browser/tests. Same UI contract test passes for both. Live run row counts: `netpulse_samples=6`, tests/outages=0. Speed test still simulated until 7e.
- **7e Ookla runner + consent** — DONE: user-installed Ookla CLI detection/spawn (args array, shell:false, `--accept-license`/`--accept-gdpr` ONLY with stored consent), stall/max watchdogs with process-tree kill, JSONL progress via 7a parser, explicit UI consent dialog + metered note, NetPulse fallback otherwise. Test rows persisted by the worker. Live fallback run: samples=11, tests=1 (partial, fallback icmp), outages=0; no consent row stored. Hourly min/max/p95 added to `docs/DECISIONS.md` backlog. — DONE: worker persists samples to SQLite (env `SOREN_DB_FILE`), main persists outages, `network:*` IPC channels back `RealNetworkService`; `services/index.ts` selects real in Electron, mock in browser/tests. Same UI contract test passes for both. Live run row counts: `netpulse_samples=6`, tests/outages=0. Speed test still simulated until 7e. — DONE: `src/engines/netpulse/storage.ts` adds migration v3 (`netpulse_samples`, `netpulse_tests`, `netpulse_outages`, indexes incl. partial unique hourly bucket), 30-day raw→hourly downsampling, idempotent retention, raw-sample size cap (oldest dropped), and 4 tests. Not yet wired into the utility process (7d/7e). — DONE: `src/engines/netpulse/worker.ts` runs as a utility process and uses `child_process.spawn` with an args array and `shell:false` for OS ping; `osPing.ts` parses 10 localized/cross-platform outputs; TCP:443 → HTTPS HEAD fallback when ICMP is blocked. Main wires powerMonitor suspend/resume (>60 s gap reset), stops polling while the window is hidden/minimized, and logs real tick observations. Still simulated: `scripts/service-worker.mjs` for console/studyflash/storage; Stage A mock network services until 7d.
- Port NetPulse measurement/outage/storage logic to `src/engines/netpulse/` + `NetworkEngineAdapter`.

## 8 — Real Console (Local Project Console engine; parity-first rules apply)
- 8a Engine port (no UI): copy to `src/engines/project-console/`, remove transport glue.
- 8b Chat button + conversation (top bar + dock shortcut Ctrl+Shift+Space).
- 8c Console App redesign with parity.
- 8d Real execution + shared safety engine + cwd escape hardening.
- 8e Data continuity (import from original data dirs).

## 9 — Real Flashcards (StudyFlash engine)
- StudyFlash DB read-only from a copy, import flow, SM-2 parity test (>= 200 inputs).

## 10 — Power Tools
- Log watcher, Project launcher, Port manager, Secret scanner, (env-file manager + JWT decoder, only if budget remains).

## 11 — Codebase Map v1 & Layout Editor
- Import graph, free-form layout editor.

## 12 — Ship
- A11Y pass, adaptive glass, backup/restore, updates, CI, docs verification.

## Ordered risks (by chance of breaking Soren)
1. **Electron packaging on this EliteBook** (6f) — WebGL2/native contexts first.
2. **Porting the old Console engine byte-for-byte** into main/utility process (8a) — child_process semantics.
3. **SM-2 parity vs StudyFlash's live data** (9) — the [npm](/api/v1/search) test must compare against the real DB.
4. **Storage migrations** (6c/6d) — backup-before-migrate + v1→v2 test.
5. **Windows-only paths/CRLF/long paths** (6a–6b, 11).
6. **Vendored components on Electron** — `style-src 'unsafe-inline'` CSP (appendix 3 note).

## Decisions to make (to raise with Tobi in Phase 6.0 review)
- [ ] **Electron version pin** (Phase 6a) — draft: latest Electron with Node >= 22.12 (needed for `node:sqlite`; VERIFIED before pin).
- [ ] **node:sqlite vs better-sqlite3** (Phase 6c) — evidence: StudyFlash server already runs on `node:sqlite` with Node ≥ 22.13 (observed v24.18.0); Soren Electron (pinned in 6a) must be checked for `node:sqlite` support; fallback is `better-sqlite3` with a Windows packaging test.
- [ ] **Ookla Speedtest CLI bundling** (Phase 7) — verified installed: 1.2.0.84 at `C:\Users\tobil\AppData\Local\Microsoft\WinGet\Packages\Ookla.Speedtest.CLI_Microsoft.Winget.Source_8wekyb3d8bbwe\speedtest.exe`; **license NOT VERIFIED** (no license text in NetPulse repo; Ookla distributes the CLI under Ookla's EULA — Tobi decides). Fallback: NetPulse Python byte-counter engine or HTTP download/upload probes.
- [ ] **Chat shortcut default**: `Ctrl+Shift+Space` (from 8b prompt) — allowed as default.
- [ ] **NetPulse launch method** — `venv\Scripts\python.exe main.py serve` etc.; `console.config.json` is the Soren-console registry to import capabilities from.
- [ ] **StudyFlash import path** — server SQLite at `server/studyflash.db` (default `DB_PATH`); verify on disk.
- [ ] **Ookla Speedtest CLI** (rewritten by Tobi during Phase 7b): **do not bundle**; detect a user-installed CLI — setting `ooklaCliPath` (Phase 7a) + auto-detect (PATH via `shutil.which`, WinGet path). Built-in fallback engine: NetPulse Python byte-counter (`live_sampler.py`) or HTTP download/upload probes against configurable endpoints (`fallbackEngine` setting). Defaults: auto-detect on (no setting).

## Notes
- All Stage A mocks stay as-is until swapped; audits at end of each phase.
- `git status` per source project before/after intake (provenance, `docs/REUSE_LOG.md`).
- Asset + HTML artifacts already in `.aistudio/` for reference.
