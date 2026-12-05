# Autonomous run — progress log

## Phase 7 — verdict: PASS WITH NOTED RISKS

- Commits (all on local `main`): `4c5bbfa` (Cloudflare fallback throughput port + flaky console test moved to perf), `6f047a0` (worker ready handshake, main-side test persistence, packaged probe extended to Network screens), `c4ee933` (TTL/IPv6 ping samples, CLI setup instructions, real-only error wording), plus the Phase 7a–7e commits already made before this run (`c6af73a`, `4288f67`, `bff0bf3`, `7d8b74d`, `052d5a3`).
- Gates: `npm run lint` 0; `npm test` 55 files / 224 tests; `npm run test:perf` 4 files / 4 tests. Clean `npm ci` was verified in Phase 6.
- Packaged proof: rebuilt NSIS installer, silent install, `npm run verify:packaged` → rootChildren 1, Network window opens, all Network tabs clicked, zero failed resources, zero exceptions, zero console errors, exit 0.
- Live run: no consent → Cloudflare fallback 67.35/63.91 Mbps with real byte transfers; consent stored → Ookla CLI 1.2.0.84 ran (81.49/108.31 Mbps, engine label `ookla`). DB after run: `netpulse_samples=55`, `netpulse_tests=4`, `netpulse_outages=0`. No `speedtest.exe`/`ping`/Soren processes remained after quit (wait for taskkill cascade required).
- Consent gating: `--accept-license`/`--accept-gdpr` only when stored consent exists (unit test); no CLI spawn without consent; UI opens a consent dialog and shows a metered-connection note + winget setup instructions.
- Source projects untouched: `git -C .../netpulse status --short -- '*.py' '*.js' '*.html'` empty (HEAD 9310bfc5). Only pre-existing `__pycache__` entries dirty.

### NOT RUN (exact manual steps)
1. Captive portal detection: connect to a portal network, open Network → Measure, run a test, confirm redirect is reported; not simulated here.
2. VPN behavior: connect a VPN, run ping + fallback, confirm expected routing; not run.
3. Physical Wi-Fi disconnect/reconnect outage demo: disconnect Wi-Fi for >2 poll ticks, confirm outage row opens; reconnect for 2 ticks, confirm closure; simulated only via state-machine tests.
4. Real OS suspend/resume with `powerMonitor`: not triggered physically; injected-clock test `resets an active outage after a long sleep gap` passed.
5. Same measurement side-by-side in standalone NetPulse UI: not run; CLI values shown in Soren only.

### Still simulated
- `scripts/service-worker.mjs` for console/studyflash/storage engines; Stage A mock services outside Network; `usedDataGb: 0` health field; outage cause stays `unknown` (never guessed); background-monitoring explicit setting + tray indicator not implemented (polling only while window visible); hourly min/max/p95 downsampling is a documented backlog item.

### Decisions / needs decision
- Ookla CLI is user-installed (winget, per-user), never bundled; license text unverified → **needs decision** for bundling.
- Fallback host lives in engine config (`speed.cloudflare.com` default, overridable), not in UI.
- No force-push; tag `phase-7-done` created fresh (not moved).

## RESUME POINT — Phase 8 not started (context budget exhausted)

State: `main` is clean and pushed through `eaab672` with `phase-7-done` on the same commit. No Phase 8 files exist yet except Soren's pre-existing Stage A console mocks.

### Phase 8 sub-step checklist (do in order; commit locally after each)
1. **8a Engine port (no UI):** read-only source at `C:\Users\tobil\Desktop\Projects\Project console` (`server/` contains the engine: `intents/`, `routes/`, `wsHandlers/`, `safety/`, `sessions/`, `checkpoint*`, `projectDiscovery`, Ollama client). Consult `docs/audit/console-PARITY.md` and `console-PARITY.md` in the source. Port matching pipeline, safety layers, project discovery, checkpointing and conversation/history into `src/engines/project-console/`; write `ConsoleEngineAdapter` implementing the existing `ConsoleService`; run in a utility process behind typed Zod IPC; port the original test suite as characterization tests without editing assertions. Prove source untouched with `git -C <source> status --short -- '*.js' '*.ts'` and HEAD hash.
2. **8b Chat button + conversation:** TopBar/Dock persistent Chat, default `Ctrl+Shift+Space`, shared conversation store with Console App and Home AskBar, deterministic first / AI only when enabled, risk cards, streaming, clear/new, copy.
3. **8c Console App redesign:** parity UI with history search/pin/rerun, plan cards, output panel, checkpoints, safety log, settings; always-dark mono surface; no AI dependency.
4. **8d Real execution + safety + cwd escape hardening:** throwaway repos/dummy children only; never touch real projects/ports.
5. **8e Data continuity:** import from original console data dir into copies, never modify the source.
6. Full Phase 8 audit (Steps 1–7), packaged proof with `verify:packaged` extended to Chat + Console, then push only if PASS/PASS WITH NOTED RISKS and no blockers; create/push `phase-8-done`.

### Remaining phases (same loop)
- **Phase 9 StudyFlash:** find DB; if unreadable, generated fixture DB, real import NOT RUN, list every SM-2 divergence without fixing legacy.
- **Phase 10 Power tools:** scanner/port manager tests only against throwaway dirs and dummy children; Phase 10 item 5 DEFERRED.
- **Phase 11 Map/Editor:** function-level call graph is OUT of scope.
- **Phase 12 Ship:** CI file written but NOT RUN locally; auto-update disabled; no releases published.

### NOT RUN carried forward
Captive portal, real VPN, physical Wi-Fi outage demo, physical suspend, side-by-side standalone NetPulse comparison (see Phase 7 section above for exact manual steps).

### Needs decision carried forward
Ookla CLI bundling/license; Soren license and third-party notices before publishing; Phase 9 SM-2 divergences; any "ask me" item discovered in later parity matrices.

### Still simulated carried forward
`scripts/service-worker.mjs` (console/studyflash/storage placeholders until their real engines land), Stage A mocks outside Network, outage cause `unknown`, background-monitoring setting/tray indicator, hourly min/max/p95 downsampling backlog.

## Phase 8 — verdict: PASS WITH NOTED RISKS (follow-up evidence, zero blockers)

- History rewrite: only `origin/main..HEAD` was rewritten. The 11 unpushed commits are `fe361eb` (8a), `dec81b8` (8b), `e7172fc` (8c), `f23bad6` (8d), `46fa59b` (8e), `2efd45a` (8f), `76fe161` (8g), `e8cf3a4` (packaged verify), `297b463` (audit fixes), `a02659b` (test fix), `1d401ff` (docs). Follow-up commits: `b75810c` (real registry + main execution), `82702b2` (packaged Console proof), `7eef52d` (24 LPC rows), `bf0b865` (empty-registry no-match).
- Fake-secret rewrite proof: `git grep` over every unpushed commit tree and the worktree finds no complete `xoxb-`, `ghp_`, `AKIA`, `glpat-` or `AIzaSy` token. Removed-token lines still appear in `git log -p` only as deletions relative to already-pushed `origin/main`; pushed history was not touched and `origin/main` remains `c85a099`.
- Real registry/execution: Console projects now come from the native folder picker, are canonicalized (syntax + realpath + directory check) and persisted at Electron `userData/console/projects.json`. The renderer is sandboxed and has no `child_process`; `CONSOLE_RUN`/`CONSOLE_CANCEL`/`CONSOLE_RUN_EVENT` stream through typed main IPC. `MockConsoleService` remains only for browser preview and Node tests.
- Packaged proof (`npm run verify:packaged`, exit 0): added `soren-e2e-app` through the picker hook, plan card appeared, dev server ran and streamed `soren-e2e-ready`; first PID 52988/port 63085 was gone after Stop; second PID 56804/port 64510 was gone after graceful quit; `Get-NetTCPConnection` showed only the 9333 harness CDP listener while running and `[]` after quit; zero failed resources, exceptions or console errors. One post-build launch timed out before exposing the CDP page (no Soren process or 9333 listener remained); the immediate retry produced this evidence.
- Safety table: 17 obfuscated/case-varied dangerous commands classified, every blocked row throws `BlockedCommandError` and asserts `spawnFn` was never called (31 focused tests). Checkpoint proof: throwaway git repo checkpoint created and `restoreCheckpoint` restored the edited file.
- LPC port: 24 of 516 active battery rows run deterministically (19 unique phrases), covering `run_project` -> `dev_server`, `run_tests`, and `git_status`. The remaining 492 are NOT RUN: 7 NLP-GATE unit rows (no Soren equivalent), 7 multi-intent rows, 72 how-to/knowledge-answer rows, and 406 rows for intents Soren does not implement or that need semantic ranking.
- Service worker: no Console simulation remains in `scripts/service-worker.mjs`; it is the generic supervised-engine worker whose only simulated behaviour is the `SOREN_SERVICE_BOOT_MS` boot delay.
- Gates after all changes: `npm run lint` 0; `npm test` 66 files / 284 tests; `npm run test:perf` 4/4; `npm run dist` succeeded; `npm run verify:packaged` exit 0.
- Source untouched: original LPC repository HEAD `c8723ebe`, `git status --short -- '*.js' '*.ts'` empty.

### NOT RUN (Phase 8)
1. Full semantic LPC characterization suite — 492/516 rows, reasons and counts above; the embedding model is not part of Soren.
2. Native folder-picker OS dialog click — packaged verification uses the documented main-only `SOREN_E2E_PICK_FOLDER` launch hook; the dialog itself was not clicked.
3. Real AI/Ollama path — AI remains opt-in and disabled by default.
4. Real project discovery from the original LPC data directory — registry is picker-driven and persisted; no legacy data import.
5. Checkpoint restore in a non-git folder — refused by policy, so no restore was attempted.

### Needs decision (Phase 8)
- Non-git project folders: checkpoint refused (safest default); confirm if Tobi wants `git init` on registration.
- Ollama endpoint/model and AI opt-in UX.
- Whether to port the remaining 492 LPC rows (mostly intents outside Soren's scope) in a later phase.

## Phase 8h — verdict: PASS WITH NOTED RISKS (zero blockers)

Phase 8h is a chat/chrome/NetPulse-skills phase, not a full LPC intent port. Commits on
local `main`: `5677e77` (8h-0 parity), `062de74` (8h-1 real cwd / signed codes / npm
preflight), `7edbb73` (8h-2 chat UI and persistence), `743560f` (8h-3 NetPulse skills),
`b811fc4` (8h-4 merged title bar and Dock visibility), plus this audit/docs commit.
Phase start was `edb7983`; tag `phase-8-done` remains there.

### Step 1 — inventory
- 8h-0..8h-4 changed 65 files (+5,753/−621 across the phase). Largest: packaged
  verification script 692 lines, `main.ts` 418, Console `Window.tsx` 367, `index.css`
  358, Console `logic/chat.ts` 352. No new `src/` file over 400 lines; the two over-400
  files (`main.ts`, verification script) were already over 400 before 8h.
- No `package.json`/lockfile and no `src/vendor` changes in 8h (`git diff --name-only
  edb7983 -- package.json package-lock.json src/vendor` empty).

### Step 2 — acceptance evidence (✅ unless marked)
- ✅ 8h-0 parity table with every user-facing row marked ported / will port / deferred and
  reasons: `docs/audit/console-chat-PARITY.md` (247 lines added).
- ✅ Signed exit codes: `-4058`/`-4092`/`-4048` keep the sign and map to plain language;
  unknown negatives show `System error` with the code; tests `exitCodes.test.ts`.
- ✅ Real cwd and real command: plan card renders registered absolute `cwd`; fake
  `cd ~/... &&` prefix removed; `preflight.test.ts` + packaged plan probe.
- ✅ npm preflight: missing root `package.json` refuses to run with a clear message;
  subfolder `package.json` returns a scoped Run suggestion. `CONSOLE_PREFLIGHT` is
  re-checked in main; 104-line preflight test file.
- ✅ Chat UI: sidebar new/rename/delete/filter, thread, composer, empty/loading/error
  states, tokens only for theme colors, manifest `surface: 'default'`. `conversations.test.ts`
  covers caps/title/rename/delete/filter; packaged keyboard probe proves Enter send and
  Shift+Enter newline.
- ✅ Message types: user text, plan (command/cwd/risk/reasons/Run/Explain/Cancel),
  streaming output with Stop/Copy/Copy redacted, result summary, error card. Blocked plans
  render `console-plan-blocked` and no Run button (`planCard.test.ts`).
- ✅ Nothing auto-runs: plan cards call `useConsoleRuns.runPlan` only from a click; single
  active run guard; unmount cancels (`useConsoleRuns.ts`), so minimize/suspend runs nothing.
- ✅ Persistence: `console.conversations.v1`, caps 30/120/400, malformed entries dropped,
  storage errors propagated (`conversations.test.ts`).
- ✅ AI: deterministic matcher first; header shows `Ready · AI off` and a disabled,
  labeled `AI helper (not configured)` slot; no Ollama wiring.
- ✅ NetPulse: status/last outage/today/speed test matched before commands; only
  `NetworkService` used; consent-absent/failed/denied opens the existing dialog; no
  auto-run; results/empty/error cards (`networkSkills.test.ts`).
- ✅ Title bar: `titleBarStyle: 'hidden'` + overlay height 36; packaged probe measured
  TopBar height 36, drag region `drag`, right padding 137.3px, content right 1146px vs
  1283px viewport; outer maximize IPC toggled and restored.
- ✅ Dock: default Always, persisted auto-hide/hidden, focus/hover reveal, delayed hide,
  transform-only motion; packaged rects: Always bottom 621 (viewport 719), Auto-hide 695,
  Hidden 695, restored 619; no dock under maximized windows.
- ✅ No Console traffic-light duplicate: no such code in `src/modules/console`; shared
  `WindowChrome` caption buttons are in-app window chrome. Native title bar is the hidden
  frame + Window Controls Overlay only.
- ✅ Themes: packaged DOM cycle applied cream `rgb(244,239,230)`, graphite `rgb(14,14,16)`,
  midnight `rgb(10,18,36)`, restored the initial theme; contrast unit tests green.
- ✅ Packaged verification: chat keyboard send, plan, Run, streamed `soren-e2e-ready`,
  Stop (PID 64164/port 60730 gone), second run then quit (PID 42040/port 59895 gone),
  `listenersAfterQuit: []`, zero failed resources/exceptions/console errors.
- ✅ Installer: rebuilt `release/Soren Setup 1.0.0.exe`, silent install exit 0; installed
  `Soren.exe` SHA-256 `1161C0CC…D19759` equals `release/win-unpacked/Soren.exe`.

### Step 3 — universal gates
- `npm run lint` (tsc strict + eslint + boundaries): 0 errors, boundaries pass.
- Boundary proof: injecting `import '@/shell/chrome/titleBarOverlay'` into
  `notes/logic/notesHelpers.ts` made `check-boundaries` exit 1 with the exact violation;
  restoring the file returned it to pass.
- `npm test`: 74 files / 339 tests passed, 0 failed, 0 skipped.
- `npm run test:perf`: 4 files / 4 tests passed.
- Hardcoded scan: colors appear only in theme/tokens, the overlay color parser and its
  tests, and the native BrowserWindow pre-paint fallback (`#f4efe6`/`#1c1a17`, replaced by
  theme colors on first paint). Text-size literals (`text-[10px]`/`[11px]`) follow an
  existing 76-use component convention; no new raw color was added to Console.
- Forbidden API scan: no `localStorage`/`fetch`/`setInterval` in the 8h UI; `Date.now` is in
  pure logic with injectable clocks; the only timer is the 220ms Dock hide delay.
- Vendor: `src/vendor` unchanged (hashes `8D85035F…` and `7C3EBB39…`); no WebGL/canvas work
  in this phase.
- Runtime: packaged verification produced zero console errors/exceptions; no Soren/Electron
  process and no 9333 listener remained after the run.
- Animation: Dock hides via `translate`/`transform`; `[data-animation='off']` sets
  `--dur-base: 0ms` and disables transitions; Reduced shortens it; no non-transform/opacity
  animation added.
- Docs: `docs/IPC.md` now lists network/console/window channels; `docs/DECISIONS.md` records
  the 8h decisions and debt. `npm run format:check` still reports 159 pre-existing files
  (not a required gate and not introduced by 8h).

### Step 4 — fakery / security
- No TODO/FIXME/`as any`/`@ts-ignore`/swallowed catch in the 8h shipped files. Mock services
  remain only for browser preview and tests.
- New IPC: `window:titlebarOverlay` (string colors/height 24–64), `window:toggleMaximize`
  and `window:state` (empty input). No paths, commands or filesystem access; handlers use the
  current main window only. Console channels remain schema-validated with `fs.read` /
  `process.spawn` declarations. No secrets were added.
- Race probes: double Run is blocked by `runningPlanId`; rapid Dock setting changes persist
  the last value; malformed conversation payloads are rejected; packaged run was repeated
  after Stop and after a graceful quit.

### Step 5 — P8 + 8h deep checks
- Deterministic-before-AI characterization test present; AI slot off.
- Obfuscated dangerous commands: 31 focused tests assert blocked rows never call `spawn`;
  `cwd` escape tests cover outside-project paths; checkpoint create/restore on a throwaway
  git repo passed.
- Children/no ports: first run stopped with PID/port gone; second run survived until app
  quit, then PID/port gone; `Get-NetTCPConnection` after quit empty.
- LPC port remains 24/516 rows (reasons in the parity doc); no regression claimed.

### Defects found and fixed (all minor; no blockers)
1. Stale IPC doc omitted Phase 7/8/8h channels — added the channel/permission table.
2. Restored snapped windows kept stale pixel rects after Dock inset changes — `sanitizeWorkspaceWindows`
   now recomputes snapped geometry from the current canvas.
3. Packaged verification reused the real `userData` profile — added the main-only
   `SOREN_E2E_USER_DATA` launch hook and an isolated throwaway profile.
4. Composer setter assumed `<input>` while chat uses `<textarea>`; phrase updated to
   `run the site`. Fixed with a tag-aware setter.
5. Dock focus/hover probes sampled at fixed delays and were flaky — now wait for the
   expected `data-dock-revealed` state (behavior unchanged).
6. Misleading macOS traffic-light CSS comment — corrected; macOS is not a packaged target.

### NOT RUN (manual steps for Tobi)
1. Native double-click on the TopBar to maximize: the drag region and maximize IPC are
   proven, but the OS double-click gesture itself was not synthesized. Manual: double-click
   an empty part of the TopBar, expect maximize; double-click again, expect restore.
2. Clicking the native minimize/maximize/close overlay buttons: they are OS-drawn and not
   reachable via CDP. Manual: click each control; close should go to tray per policy.
3. macOS traffic-light layout: not a build target (`electron-builder --win --x64` only).
4. Physical suspend/resume while a Console run is active: code cancels on unmount and the
   packaged minimize/unmount path is read, but no physical suspend was triggered.
5. Real Ookla speed test launched from the chat card with the consent dialog: consent logic
   is unit-tested; no live CLI run was made in this phase.
6. Clean `npm ci`: package files are unchanged in 8h; the Phase 6 clean-install proof still
   applies, but it was not re-run.
7. Full screenshot sweep of all themes: DOM colors were cycled in the packaged app; no
   screenshot comparison was captured.

### Simulated / mocked (explicit)
- NetPulse skill tests use fake samples/outages; the packaged speed test was not run.
- Console packaged runs use a throwaway `soren-e2e-app` and a temporary `userData` profile.
- `MockConsoleService` remains for browser preview/tests only; packaged execution is real.
- AI remains disabled; no Ollama call exists.

### Needs decision
- Whether macOS ever becomes a build target (requires a platform-specific traffic-light
  inset; WCO env vars are Windows/Linux).
- Whether to add an explicit renderer double-click handler (not added to avoid toggling twice
  on top of native drag-region behavior).
- Whether to port the remaining 492 LPC rows and the deferred chat intents (file/git/tool
  skills) in a later phase.

## Phase 9 - Real flashcards (implementation evidence; final audit pending)

Commits on local `main`: `3841258` + `3022748` (9a reader), `4e13834` (9b shared SM-2 and
parity report), `54404da` (9c/9d real service + verified import), plus the 9e commit.
No push or tag yet.

### 9a - Read-only source reader (RAN)
- `src/engines/studyflash/import/reader.ts` (+ split `legacyTables.ts`) opens a copied
  StudyFlash SQLite database read-only, runs `PRAGMA quick_check`, maps years/semesters/
  courses/topics/cards/reviews/sessions/tags/media, and preserves unmapped columns in
  `legacy_json`.
- Fixture tests cover duplicates, missing fields, orphans, invalid dates/ratings/numbers,
  BOM/replacement characters, unsupported media and unknown columns. `npm test` was green.
- Real source inspected **read-only from a copy** at
  `C:\Users\tobil\Desktop\Projects\StudyFlash\server\studyflash.db` plus its `-wal`/`-shm`.
  Counts: 2 years, 2 semesters, 2 courses, 2 topics, 0 cards, 0 reviews, 0 sessions. Source
  hashes before/after copy: db `5C9DEC18...`, wal `2DBA0521...`, shm `4FAB4A29...` (unchanged).
- The original database was never opened for writing; generated fixture databases are used
  for deterministic tests.

### 9b - One shared SM-2 module and parity (RAN; Needs decision)
- `src/engines/studyflash/sm2.ts` is the only runtime SM-2 implementation; all UI/store
  imports point at it. Legacy code copied verbatim to `test/fixtures/legacy-sm2.js` with
  StudyFlash commit `3512f98c...` and source SHA-256 `821687F2...`.
- 320 generated inputs: 59 exact matches, 261 divergences, 0 unclassified. Causes: Again
  interval (80), Again quality map (64), Easy bonus (76), first/second review (5), Good
  growth guard (22), Hard policy (78), Hard sub-day reset (30). Full table and the three
  options are in `docs/audit/studyflash-SM2-PARITY.md`. No legacy behaviour was changed.
- **Needs decision (Tobi):** keep Soren's engine, port the legacy policy, or add a per-card
  scheduler flag.

### 9c - Dry-run, backup, one transaction, verification, idempotence (RAN)
- Main copies the chosen `.db` + sidecars to the OS temp directory, hashes the original
  before/after, and returns a token-bound dry-run report (counts, anomalies, duplicates,
  unknown columns, sample ids). Confirm re-checks the original hash and the reviewed copy
  fingerprint, writes a `VACUUM INTO` backup under `<userData>/storage/backups/`, imports in
  one transaction and verifies counts, sample cards, review totals and the source hash.
- Deterministic `sf-*` ids make a second import insert zero rows; the test asserts the
  second run reports 9 skipped rows and leaves 2 cards / 2 reviews / 1 session.
- Tests: `store.test.ts` (3), `importManager.test.ts` (4), `flashcardsIpc.test.ts` (5).

### 9d - Real service + exports + dropped code (RAN)
- Electron now selects `RealFlashcardsService` over typed IPC; browser preview/tests keep
  `MockFlashcardsService`. `flashcardsServiceContract.test.ts` runs the same core contract
  against both and exercises the real import end-to-end.
- Migration v4 adds `flashcards_nodes`, `flashcards_cards`, `flashcards_reviews`,
  `flashcards_settings` and `flashcards_legacy_sessions`; save/import are single transactions.
- CSV and Anki TSV exports are unchanged and still available in the library pane.
- The simulated `studyflash` supervisor entry was removed from `SUPERVISED_SERVICE_IDS`;
  `scripts/service-worker.mjs` now backs only the remaining console/storage placeholders.
- Dropped PWA service worker, IndexedDB snapshot cache, pending-review queue and offline
  sync are recorded in `docs/audit/studyflash-DROPPED.md`.

### 9e - 10k-card review start (MEASURED)
- `flashcards.perf.test.ts`: 30 runs on 10,000 cards. All-due: median 0.12 ms, p95 0.36 ms,
  max 1.98 ms. Only-10-due (full scan): median 1.09 ms, p95 3.07 ms, max 3.91 ms. Budget
  500 ms. Method and numbers in `docs/audit/studyflash-PERF.md`.

### Gates at this point (RAN)
- `npm run lint`: 0 errors, boundaries passed.
- `npm test`: 80 files / 358 tests passed.
- `npm run test:perf`: 5 files / 5 tests passed.

### Not yet done
- Full Phase 9 audit (Steps 1-7 + P9), clean `npm ci`, rebuild/reinstall installer,
  packaged Flashcards import dry-run + one review, zero-console-error capture, child-kill
  proof, push and `phase-9-done` tag. 9c/9d currently have no packaged evidence.
